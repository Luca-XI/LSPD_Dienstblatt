import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRanks } from '../context/RanksContext';
import UserFormModal from '../components/UserFormModal';
import ConfirmModal from '../components/ConfirmModal';
import { io } from 'socket.io-client';

const API = '/api';

export default function UserManagement() {
  const { user, getAuthHeaders, token } = useAuth();
  const { getRankName, MAX_RANK, MIN_RANK, RANK_OPTIONS } = useRanks();
  const navigate = useNavigate();
  const rank = user?.rank != null ? Number(user.rank) : 0;
  const isAdmin = user?.role === 'admin';
  const canManageUsers = rank >= 10 || isAdmin;
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [timeSummary, setTimeSummary] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterRank, setFilterRank] = useState('');

  useEffect(() => {
    if (!canManageUsers) {
      navigate('/', { replace: true });
      return;
    }
    fetchUsers();
  }, [canManageUsers, navigate]);

  useEffect(() => {
    if (!canManageUsers || !token) return;
    const socket = io({ auth: { token } });
    socket.on('users:changed', () => {
      fetchUsers();
    });
    return () => {
      socket.off('users:changed');
      socket.disconnect();
    };
  }, [canManageUsers, token]);

  const fetchUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API}/users`, { headers: getAuthHeaders() });
      if (res.status === 403) {
        navigate('/', { replace: true });
        return;
      }
      if (!res.ok) throw new Error((await res.json()).error || 'Laden fehlgeschlagen');
      const list = await res.json();
      list.sort((a, b) => {
        const ra = a.rank != null ? Number(a.rank) : -1;
        const rb = b.rank != null ? Number(b.rank) : -1;
        if (rb !== ra) return rb - ra;
        const da = new Date(a.rank_updated_at || a.created_at || 0).getTime();
        const db = new Date(b.rank_updated_at || b.created_at || 0).getTime();
        return da - db;
      });
      setUsers(list);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (data) => {
    const res = await fetch(`${API}/users`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Anlegen fehlgeschlagen');
    setShowForm(false);
    fetchUsers();
  };

  const handleUpdate = async (id, data) => {
    const res = await fetch(`${API}/users/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Speichern fehlgeschlagen');
    setEditingUser(null);
    fetchUsers();
  };

  const handlePromote = async (u) => {
    const currentRank = u.rank != null ? Number(u.rank) : 0;
    if (currentRank >= MAX_RANK) return;
    setError('');
    try {
      await handleUpdate(u.id, { rank: currentRank + 1 });
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDemote = async (u) => {
    const currentRank = u.rank != null ? Number(u.rank) : 0;
    if (currentRank <= MIN_RANK) return;
    setError('');
    try {
      await handleUpdate(u.id, { rank: currentRank - 1 });
    } catch (e) {
      setError(e.message);
    }
  };

  const handleEntlassen = (id) => {
    if (Number(id) === user?.id) {
      setError('Du kannst dich nicht selbst entlassen.');
      return;
    }
    const targetUser = users.find(u => u.id === id);
    setConfirmModal({
      title: 'Benutzer entlassen',
      message: `Möchtest du "${targetUser?.display_name || targetUser?.username || 'diesen Benutzer'}" wirklich entlassen? Der Benutzer wird aus dem System entfernt.`,
      confirmText: 'Entlassen',
      confirmColor: 'red',
      onConfirm: async () => {
        setConfirmModal(null);
        setError('');
        const res = await fetch(`${API}/users/${id}`, {
          method: 'DELETE',
          headers: getAuthHeaders(),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Entlassung fehlgeschlagen');
          return;
        }
        fetchUsers();
      },
    });
  };

  const formatDate = (str) => {
    if (!str) return '–';
    return new Date(str).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const formatDateTime = (str) => {
    if (!str) return '–';
    return new Date(str).toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const filteredUsers = users.filter((u) => {
    const search = filterSearch.trim().toLowerCase();
    if (search) {
      const name = `${u.first_name || ''} ${u.last_name || ''} ${u.display_name || ''} ${u.phone || ''} ${u.email || ''}`.toLowerCase();
      if (!name.includes(search)) return false;
    }
    if (filterRank !== '') {
      const r = u.rank != null ? Number(u.rank) : -1;
      if (r !== Number(filterRank)) return false;
    }
    return true;
  });

  const handleRowDoubleClick = async (u) => {
    setDetailUser(u);
    setTimeSummary(null);
    setDetailLoading(true);
    try {
      const res = await fetch(`${API}/users/${u.id}/time-summary?days=14`, { headers: getAuthHeaders() });
      if (res.ok) setTimeSummary(await res.json());
      else setTimeSummary({ error: (await res.json()).error || 'Laden fehlgeschlagen' });
    } catch (e) {
      setTimeSummary({ error: e.message });
    } finally {
      setDetailLoading(false);
    }
  };

  if (!canManageUsers) return null;

  return (
    <>
      <header className="border-b border-slate-700 bg-slate-800/50 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-lspd-gold">Benutzerverwaltung</h2>
        <button onClick={() => { setEditingUser(null); setShowForm(true); }} className="btn-lspd">
          + Benutzer anlegen
        </button>
      </header>

      <div className="flex-1 p-6 overflow-auto min-w-0">
        <div className="w-full max-w-full">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          {loading ? (
            <div className="p-8 text-center text-slate-400">Laden …</div>
          ) : (
            <div className="card-lspd overflow-hidden w-full">
              <div className="flex flex-wrap items-center gap-3 p-4 border-b border-slate-700">
                <label className="flex items-center gap-2 text-sm text-slate-400">
                  Suche
                  <input
                    type="text"
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    placeholder="Name, Telefon, E-Mail …"
                    className="input-lspd py-1.5 text-sm min-w-[200px]"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-400">
                  Rang
                  <select
                    value={filterRank}
                    onChange={(e) => setFilterRank(e.target.value)}
                    className="input-lspd py-1.5 text-sm min-w-[180px]"
                  >
                    <option value="">Alle</option>
                    {RANK_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.value} – {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                {(filterSearch.trim() || filterRank !== '') && (
                  <button
                    type="button"
                    onClick={() => { setFilterSearch(''); setFilterRank(''); }}
                    className="text-slate-500 hover:text-slate-300 text-sm"
                  >
                    Filter zurücksetzen
                  </button>
                )}
              </div>
              <table className="w-full text-sm table-fixed">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-700">
                    <th className="text-left px-3 py-2 w-[10%]">Vorname</th>
                    <th className="text-left px-3 py-2 w-[10%]">Nachname</th>
                    <th className="text-left px-3 py-2 w-[10%]">Telefon</th>
                    <th className="text-left px-3 py-2 w-[14%]">E-Mail</th>
                    <th className="text-left px-3 py-2 w-[14%]">Rang</th>
                    <th className="text-left px-3 py-2 w-[8%]">Profil ID</th>
                    <th className="text-left px-3 py-2 w-[9%]">Erstellt</th>
                    <th className="text-right px-3 py-2 w-[25%]">Aktionen</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const uRank = u.rank != null ? Number(u.rank) : 0;
                    const isSelf = u.id === user?.id;
                    const canChangeUser = !isSelf && (isAdmin || uRank < rank);
                    const canPromoteTo10Plus = isAdmin || rank >= 11;
                    const canPromote = canChangeUser && uRank < MAX_RANK && (uRank + 1 < 10 || canPromoteTo10Plus);
                    const canDemote = canChangeUser && uRank > MIN_RANK;
                    return (
                      <tr
                        key={u.id}
                        className="border-b border-slate-700/50 hover:bg-slate-800/50 cursor-pointer"
                        onDoubleClick={() => handleRowDoubleClick(u)}
                        title="Doppelklick für Details"
                      >
                        <td className="px-3 py-2 font-medium truncate" title={u.first_name || ''}>{u.first_name || '–'}</td>
                        <td className="px-3 py-2 text-slate-400 truncate" title={u.last_name || ''}>{u.last_name || '–'}</td>
                        <td className="px-3 py-2 text-slate-400 truncate" title={u.phone || ''}>{u.phone || '–'}</td>
                        <td className="px-3 py-2 text-slate-400 truncate" title={u.email || ''}>{u.email || '–'}</td>
                        <td className={`px-3 py-2 truncate font-medium ${uRank >= 10 ? 'text-red-500' : 'text-slate-400'}`} title={getRankName(u.rank)}>
                          {getRankName(u.rank)}
                        </td>
                        <td className="px-3 py-2 text-slate-400 truncate" title={u.profile_id || ''}>{u.profile_id || '–'}</td>
                        <td className="px-3 py-2 text-slate-500 text-xs">{formatDate(u.created_at)}</td>
                        <td className="px-3 py-2" onDoubleClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap gap-1 justify-end">
                            <button
                              onClick={() => { setShowForm(false); setEditingUser(u); }}
                              disabled={!canChangeUser}
                              className="px-2 py-1 rounded text-xs bg-slate-700 text-slate-300 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed"
                              title={canChangeUser ? 'Bearbeiten' : 'Nur Benutzer mit niedrigerem Rang bearbeitbar'}
                            >
                              Bearbeiten
                            </button>
                            <button
                              onClick={() => handlePromote(u)}
                              disabled={!canPromote}
                              className="px-2 py-1 rounded text-xs bg-green-800/70 text-green-200 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                              title={canPromote ? 'Befördern' : uRank + 1 >= 10 && !canPromoteTo10Plus ? 'Rang 10+ nur ab Rang 11 vergebbar' : 'Nur niedrigere Ränge beförderbar'}
                            >
                              Befördern
                            </button>
                            <button
                              onClick={() => handleDemote(u)}
                              disabled={!canDemote}
                              className="px-2 py-1 rounded text-xs bg-amber-800/70 text-amber-200 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Degradieren"
                            >
                              Degradieren
                            </button>
                            <button
                              onClick={() => handleEntlassen(u.id)}
                              disabled={!canChangeUser}
                              className="px-2 py-1 rounded text-xs bg-red-800/70 text-red-200 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Entlassen"
                            >
                              Entlassen
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredUsers.length === 0 && (
                <div className="p-8 text-center text-slate-500">
                  {users.length === 0 ? 'Noch keine Benutzer.' : 'Keine Einträge für die gewählten Filter.'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <UserFormModal
          currentUser={user}
          onSave={handleCreate}
          onClose={() => setShowForm(false)}
        />
      )}
      {editingUser && (
        <UserFormModal
          currentUser={user}
          user={editingUser}
          onSave={(data) => handleUpdate(editingUser.id, data)}
          onClose={() => setEditingUser(null)}
        />
      )}

      {detailUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setDetailUser(null)}
        >
          <div
            className="card-lspd w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-700 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-lspd-gold">
                Details – {detailUser.display_name}
              </h3>
              <button
                onClick={() => setDetailUser(null)}
                className="px-3 py-1 rounded border border-slate-600 text-slate-300 hover:bg-slate-700"
              >
                Schließen
              </button>
            </div>
            <div className="p-4 overflow-auto flex-1 space-y-4">
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt className="text-slate-500">Vorname</dt>
                <dd className="text-slate-200">{detailUser.first_name || '–'}</dd>
                <dt className="text-slate-500">Nachname</dt>
                <dd className="text-slate-200">{detailUser.last_name || '–'}</dd>
                <dt className="text-slate-500">Telefon</dt>
                <dd className="text-slate-200">{detailUser.phone || '–'}</dd>
                <dt className="text-slate-500">E-Mail</dt>
                <dd className="text-slate-200">{detailUser.email || '–'}</dd>
                <dt className="text-slate-500">Rang</dt>
                <dd className="text-slate-200">{getRankName(detailUser.rank)}</dd>
                <dt className="text-slate-500">Erstellt</dt>
                <dd className="text-slate-200">{formatDate(detailUser.created_at)}</dd>
              </dl>

              <div>
                <h4 className="text-lspd-gold font-medium mb-2">Dienststunden (letzte 14 Tage)</h4>
                {detailLoading ? (
                  <p className="text-slate-400 text-sm">Laden …</p>
                ) : timeSummary?.error ? (
                  <p className="text-red-400 text-sm">{timeSummary.error}</p>
                ) : timeSummary ? (
                  <>
                    <p className="text-slate-200 text-sm mb-3">
                      <strong>{Number(timeSummary.totalHours).toFixed(1)} h</strong> gesamt
                    </p>
                    {timeSummary.pairs?.length > 0 ? (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-slate-500 border-b border-slate-700">
                            <th className="text-left py-2">Einstempelung</th>
                            <th className="text-left py-2">Ausstempelung</th>
                          </tr>
                        </thead>
                        <tbody>
                          {timeSummary.pairs.map((p, i) => (
                            <tr key={i} className="border-b border-slate-700/50">
                              <td className="py-1.5 text-green-400">{formatDateTime(p.startAt)}</td>
                              <td className="py-1.5 text-amber-400">
                                {p.endAt ? formatDateTime(p.endAt) : '–'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-slate-500 text-sm">Keine Stempel in den letzten 14 Tagen.</p>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmModal && (
        <ConfirmModal
          title={confirmModal.title}
          message={confirmModal.message}
          confirmText={confirmModal.confirmText}
          cancelText={confirmModal.cancelText}
          confirmColor={confirmModal.confirmColor}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal(null)}
        />
      )}
    </>
  );
}
