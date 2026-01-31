import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from './ConfirmModal';

const API = '/api';

export default function StreifenApp() {
  const { getAuthHeaders } = useAuth();
  const [patrols, setPatrols] = useState([]);
  const [availableVehicles, setAvailableVehicles] = useState([]);
  const [availablePatrolNames, setAvailablePatrolNames] = useState([]);
  const [availableUsers, setAvailableUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [selectedPatrolNameId, setSelectedPatrolNameId] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [addMemberPatrolId, setAddMemberPatrolId] = useState(null);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(null);

  const fetchPatrols = useCallback(async () => {
    const res = await fetch(`${API}/patrols`, { headers: getAuthHeaders() });
    if (res.ok) setPatrols(await res.json());
  }, [getAuthHeaders]);

  const fetchAvailableVehicles = useCallback(async () => {
    const res = await fetch(`${API}/patrols/vehicles-available`, { headers: getAuthHeaders() });
    if (res.ok) setAvailableVehicles(await res.json());
  }, [getAuthHeaders]);

  const fetchAvailablePatrolNames = useCallback(async () => {
    const res = await fetch(`${API}/patrols/patrol-names-available`, { headers: getAuthHeaders() });
    if (res.ok) setAvailablePatrolNames(await res.json());
  }, [getAuthHeaders]);

  const fetchAvailableUsers = useCallback(async () => {
    const res = await fetch(`${API}/patrols/available-users`, { headers: getAuthHeaders() });
    if (res.ok) setAvailableUsers(await res.json());
  }, [getAuthHeaders]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchPatrols(), fetchAvailableVehicles(), fetchAvailablePatrolNames(), fetchAvailableUsers()])
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [fetchPatrols, fetchAvailableVehicles, fetchAvailablePatrolNames, fetchAvailableUsers]);

  const handleCreatePatrol = async (e) => {
    e.preventDefault();
    setError('');
    if (!selectedPatrolNameId) {
      setError('Bitte einen Streifenname auswählen.');
      return;
    }
    if (!selectedVehicleId) {
      setError('Bitte ein Fahrzeug auswählen.');
      return;
    }
    setCreateLoading(true);
    try {
      const res = await fetch(`${API}/patrols`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          patrolNameId: Number(selectedPatrolNameId),
          vehicleId: Number(selectedVehicleId),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Streife konnte nicht erstellt werden');
      setShowCreateModal(false);
      setSelectedPatrolNameId('');
      setSelectedVehicleId('');
      await Promise.all([fetchPatrols(), fetchAvailableVehicles(), fetchAvailablePatrolNames()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleAddMember = async (patrolId) => {
    if (!selectedUserId) return;
    setError('');
    try {
      const res = await fetch(`${API}/patrols/${patrolId}/members`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId: Number(selectedUserId) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Hinzufügen fehlgeschlagen');
      setAddMemberPatrolId(null);
      setSelectedUserId('');
      await Promise.all([fetchPatrols(), fetchAvailableUsers()]);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleRemoveMember = async (patrolId, userId) => {
    setError('');
    try {
      const res = await fetch(`${API}/patrols/${patrolId}/members/${userId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Entfernen fehlgeschlagen');
      await Promise.all([fetchPatrols(), fetchAvailableUsers()]);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleEndPatrol = async (patrolId) => {
    setError('');
    try {
      const res = await fetch(`${API}/patrols/${patrolId}/end`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Streife konnte nicht beendet werden');
      setConfirmEnd(null);
      await Promise.all([fetchPatrols(), fetchAvailableVehicles(), fetchAvailablePatrolNames(), fetchAvailableUsers()]);
    } catch (e) {
      setError(e.message);
      setConfirmEnd(null);
    }
  };

  return (
    <div className="card-lspd overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-600 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lspd-gold font-semibold">Streifen-App</h3>
        <button
          type="button"
          onClick={() => { setError(''); setSelectedPatrolNameId(''); setSelectedVehicleId(''); setShowCreateModal(true); fetchAvailableVehicles(); fetchAvailablePatrolNames(); }}
          disabled={availableVehicles.length === 0 || availablePatrolNames.length === 0}
          className="px-3 py-1.5 rounded-lg bg-lspd-blue text-lspd-gold text-sm font-medium hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          + Neue Streife
        </button>
      </div>
      <div className="p-4">
        {error && (
          <div className="mb-3 p-2 rounded bg-red-900/40 border border-red-700 text-red-200 text-sm">
            {error}
          </div>
        )}
        {loading ? (
          <div className="text-center text-slate-400 py-6">Laden …</div>
        ) : patrols.length === 0 ? (
          <div className="text-center text-slate-500 py-6">
            Keine aktiven Streifen. Erstelle eine neue Streife und wähle ein Fahrzeug aus der Verwaltung.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-h-80 overflow-y-auto">
            {patrols.map((patrol) => (
              <div
                key={patrol.id}
                className="p-3 rounded-lg flex flex-col min-w-0 bg-slate-800 border-2 border-lspd-blue/60 shadow-lg shadow-slate-900/50 ring-1 ring-slate-600/50"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-lg font-medium text-slate-200 truncate">
                      {patrol.patrol_name || patrol.vehicle?.bezeichnung || 'Streife'}
                    </div>
                    <div className="text-slate-500 text-xs truncate">
                      {patrol.vehicle?.kennzeichen} · {patrol.vehicle?.bezeichnung}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmEnd(patrol)}
                    className="shrink-0 px-2 py-1 rounded text-xs bg-red-800/70 text-red-200 hover:bg-red-700"
                  >
                    Beenden
                  </button>
                </div>
                <div className="flex flex-col gap-1.5 mt-1">
                  <span className="text-slate-500 text-xs">Mitglieder:</span>
                  {patrol.members?.length === 0 ? (
                    <span className="text-slate-500 text-sm">–</span>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {patrol.members?.map((m) => (
                        <div
                          key={m.user_id}
                          className="flex items-center justify-between gap-1 px-2 py-0.5 rounded bg-slate-700 text-slate-300 text-sm min-w-0"
                        >
                          <span className="truncate">{m.display_name}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(patrol.id, m.user_id)}
                            className="shrink-0 text-red-400 hover:text-red-300"
                            title="Von Streife entfernen"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {addMemberPatrolId === patrol.id ? (
                    <div className="flex flex-col gap-1.5 mt-0.5">
                      <select
                        value={selectedUserId}
                        onChange={(e) => setSelectedUserId(e.target.value)}
                        className="input-lspd py-1 text-sm w-full"
                      >
                        <option value="">– auswählen –</option>
                        {availableUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.display_name || `${u.first_name} ${u.last_name}`}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleAddMember(patrol.id)}
                          disabled={!selectedUserId}
                          className="px-2 py-1 rounded text-xs bg-green-800/70 text-green-200 hover:bg-green-700 disabled:opacity-50"
                        >
                          Hinzufügen
                        </button>
                        <button
                          type="button"
                          onClick={() => { setAddMemberPatrolId(null); setSelectedUserId(''); }}
                          className="text-slate-500 hover:text-slate-300 text-xs"
                        >
                          Abbrechen
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setAddMemberPatrolId(patrol.id); setSelectedUserId(''); fetchAvailableUsers(); }}
                      className="px-2 py-1 rounded text-xs bg-slate-700 text-slate-300 hover:bg-slate-600 text-left w-fit"
                    >
                      + Mitglied hinzufügen
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreateModal && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => { setShowCreateModal(false); setSelectedPatrolNameId(''); setSelectedVehicleId(''); setError(''); }}
        >
          <div
            className="card-lspd w-full max-w-md p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-lspd-gold mb-4">Neue Streife erstellen</h3>
            <form onSubmit={handleCreatePatrol} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Streifenname</label>
                <select
                  value={selectedPatrolNameId}
                  onChange={(e) => setSelectedPatrolNameId(e.target.value)}
                  className="input-lspd w-full"
                  required
                >
                  <option value="">– Streife wählen –</option>
                  {availablePatrolNames.map((pn) => (
                    <option key={pn.id} value={pn.id}>
                      {pn.name}
                    </option>
                  ))}
                </select>
                {availablePatrolNames.length === 0 && (
                  <p className="text-slate-500 text-xs mt-1">
                    Keine freien Streifennamen. Alle sind vergeben oder es sind keine unter Administration → Streifen angelegt.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Fahrzeug</label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  className="input-lspd w-full"
                  required
                >
                  <option value="">– Fahrzeug wählen –</option>
                  {availableVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.bezeichnung} · {v.kennzeichen} ({v.fahrzeug_id})
                    </option>
                  ))}
                </select>
                {availableVehicles.length === 0 && (
                  <p className="text-slate-500 text-xs mt-1">
                    Keine freien Fahrzeuge. Alle Fahrzeuge sind in Streifen oder es sind keine in der Administration angelegt.
                  </p>
                )}
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-lspd flex-1" disabled={createLoading || !selectedPatrolNameId || !selectedVehicleId}>
                  {createLoading ? 'Erstellen …' : 'Streife erstellen'}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowCreateModal(false); setSelectedVehicleId(''); setError(''); }}
                  className="px-4 py-2 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700"
                >
                  Abbrechen
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {confirmEnd && createPortal(
        <ConfirmModal
          title="Streife beenden"
          message={`Streife "${confirmEnd.patrol_name || confirmEnd.vehicle?.bezeichnung}" wirklich beenden? Fahrzeug und Streifenname sind danach wieder verfügbar.`}
          confirmText="Beenden"
          confirmColor="red"
          onConfirm={() => handleEndPatrol(confirmEnd.id)}
          onCancel={() => setConfirmEnd(null)}
        />,
        document.body
      )}
    </div>
  );
}
