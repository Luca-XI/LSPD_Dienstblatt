import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { io } from 'socket.io-client';

const API = '/api';

export default function Zeitstempelung() {
  const { user, getAuthHeaders, token } = useAuth();
  const navigate = useNavigate();
  const rank = user?.rank != null ? Number(user.rank) : 0;
  const canSee = rank >= 10 || user?.role === 'admin';
  const [stamps, setStamps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [filterUser, setFilterUser] = useState('');

  useEffect(() => {
    if (!canSee) {
      navigate('/', { replace: true });
      return;
    }
    fetchStamps();
  }, [canSee, navigate, filterFrom, filterTo]);

  useEffect(() => {
    if (!canSee || !token) return;
    const socket = io({ auth: { token } });
    socket.on('timestamps:changed', () => {
      fetchStamps();
    });
    return () => {
      socket.off('timestamps:changed');
      socket.disconnect();
    };
  }, [canSee, token]);

  const fetchStamps = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ all: '1' });
      if (filterFrom) params.set('from', filterFrom);
      if (filterTo) params.set('to', filterTo);
      const res = await fetch(`${API}/time-stamps?${params.toString()}`, { headers: getAuthHeaders() });
      if (res.status === 403) {
        navigate('/', { replace: true });
        return;
      }
      if (!res.ok) throw new Error((await res.json()).error || 'Laden fehlgeschlagen');
      setStamps(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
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

  // Stempel zu Paaren (Einstempelung + Ausstempelung) pro Zeile
  const pairs = (() => {
    const byUser = new Map();
    for (const s of stamps) {
      const key = s.user_id;
      if (!byUser.has(key)) byUser.set(key, []);
      byUser.get(key).push({ ...s, at: new Date(s.stamped_at) });
    }
    const rows = [];
    for (const list of byUser.values()) {
      list.sort((a, b) => a.at - b.at);
      for (let i = 0; i < list.length; i++) {
        if (list[i].type === 'start') {
          const endStamp = list[i + 1]?.type === 'end' ? list[i + 1] : null;
          rows.push({
            id: list[i].id,
            display_name: list[i].display_name || '–',
            startAt: list[i].stamped_at,
            endAt: endStamp ? endStamp.stamped_at : null,
          });
          if (endStamp) i++;
        }
      }
    }
    rows.sort((a, b) => new Date(b.startAt) - new Date(a.startAt));
    return rows;
  })();

  const uniqueNames = [...new Set(pairs.map((p) => p.display_name))].filter(Boolean).sort();
  const filteredPairs = filterUser
    ? pairs.filter((p) => p.display_name === filterUser)
    : pairs;

  if (!canSee) return null;

  return (
    <>
      <header className="border-b border-slate-700 bg-slate-800/50 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-lspd-gold">Zeitstempelung</h2>
        <button onClick={fetchStamps} className="text-slate-400 hover:text-white text-sm">
          Aktualisieren
        </button>
      </header>

      <div className="flex-1 p-6 overflow-auto min-w-0">
        <div className="w-full max-w-4xl space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-400">
              Von
              <input
                type="date"
                value={filterFrom}
                onChange={(e) => setFilterFrom(e.target.value)}
                className="input-lspd py-1.5 text-sm max-w-[140px]"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-400">
              Bis
              <input
                type="date"
                value={filterTo}
                onChange={(e) => setFilterTo(e.target.value)}
                className="input-lspd py-1.5 text-sm max-w-[140px]"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-400">
              Benutzer
              <select
                value={filterUser}
                onChange={(e) => setFilterUser(e.target.value)}
                className="input-lspd py-1.5 text-sm min-w-[160px]"
              >
                <option value="">Alle</option>
                {uniqueNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {(filterFrom || filterTo || filterUser) && (
              <button
                type="button"
                onClick={() => {
                  setFilterFrom('');
                  setFilterTo('');
                  setFilterUser('');
                }}
                className="text-slate-500 hover:text-slate-300 text-sm"
              >
                Filter zurücksetzen
              </button>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          {loading ? (
            <div className="p-8 text-center text-slate-400">Laden …</div>
          ) : (
            <div className="card-lspd overflow-hidden w-full">
              <p className="px-4 py-2 text-slate-500 text-sm border-b border-slate-700">
                {filterFrom || filterTo ? 'Zeitraum gefiltert' : 'Letzte 7 Tage'} – Einstempelung / Ausstempelung pro Zeile (Rang 10+)
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-700">
                    <th className="text-left px-4 py-3">Benutzer</th>
                    <th className="text-left px-4 py-3">Einstempelung</th>
                    <th className="text-left px-4 py-3">Ausstempelung</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPairs.map((row, idx) => (
                    <tr key={row.id + '-' + idx} className="border-b border-slate-700/50 hover:bg-slate-800/50">
                      <td className="px-4 py-3 text-slate-200">{row.display_name}</td>
                      <td className="px-4 py-3 text-green-400">{formatDateTime(row.startAt)}</td>
                      <td className="px-4 py-3 text-amber-400">
                        {row.endAt ? formatDateTime(row.endAt) : '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredPairs.length === 0 && (
                <div className="p-8 text-center text-slate-500">
                  {pairs.length === 0 ? 'Noch keine Stempel.' : 'Keine Einträge für die gewählten Filter.'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
