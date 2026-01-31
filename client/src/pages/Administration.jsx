import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const API = '/api';

export default function Administration() {
  const { user, getAuthHeaders } = useAuth();
  const navigate = useNavigate();
  const rank = user?.rank != null ? Number(user.rank) : 0;
  const canAccess = rank >= 10 || user?.role === 'admin';
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [bezeichnung, setBezeichnung] = useState('');
  const [fahrzeugId, setFahrzeugId] = useState('');
  const [kennzeichen, setKennzeichen] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('fahrzeuge');
  const [patrolNames, setPatrolNames] = useState([]);
  const [showPatrolNameForm, setShowPatrolNameForm] = useState(false);
  const [editingPatrolName, setEditingPatrolName] = useState(null);
  const [patrolNameValue, setPatrolNameValue] = useState('');
  const [streifenAppEnabled, setStreifenAppEnabled] = useState(true);
  const [streifenAppLoading, setStreifenAppLoading] = useState(false);
  const [streifenAppSaving, setStreifenAppSaving] = useState(false);

  useEffect(() => {
    if (!canAccess) {
      navigate('/', { replace: true });
      return;
    }
    fetchVehicles();
  }, [canAccess, navigate]);

  useEffect(() => {
    if (canAccess && activeTab === 'streifen') fetchPatrolNames();
  }, [canAccess, activeTab]);

  useEffect(() => {
    if (!canAccess || activeTab !== 'streifen-app') return;
    let cancelled = false;
    setStreifenAppLoading(true);
    fetch(`${API}/settings/streifen-app`, { headers: getAuthHeaders() })
      .then((res) => {
        if (res.status === 403) { navigate('/', { replace: true }); return; }
        return res.json();
      })
      .then((data) => {
        if (!cancelled && data != null) setStreifenAppEnabled(!!data.enabled);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setStreifenAppLoading(false); });
    return () => { cancelled = true; };
  }, [canAccess, activeTab, navigate, getAuthHeaders]);

  const fetchPatrolNames = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API}/patrol-names`, { headers: getAuthHeaders() });
      if (res.status === 403) { navigate('/', { replace: true }); return; }
      if (!res.ok) throw new Error((await res.json()).error || 'Laden fehlgeschlagen');
      setPatrolNames(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchVehicles = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API}/vehicles`, { headers: getAuthHeaders() });
      if (res.status === 403) {
        navigate('/', { replace: true });
        return;
      }
      if (!res.ok) throw new Error((await res.json()).error || 'Laden fehlgeschlagen');
      setVehicles(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditingVehicle(null);
    setBezeichnung('');
    setFahrzeugId('');
    setKennzeichen('');
    setShowForm(true);
  };

  const openEdit = (v) => {
    setEditingVehicle(v);
    setBezeichnung(v.bezeichnung || '');
    setFahrzeugId(v.fahrzeug_id || '');
    setKennzeichen(v.kennzeichen || '');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingVehicle(null);
    setBezeichnung('');
    setFahrzeugId('');
    setKennzeichen('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!bezeichnung.trim() || !fahrzeugId.trim() || !kennzeichen.trim()) {
      setError('Fahrzeugbezeichnung, Fahrzeug-ID und Kennzeichen sind erforderlich.');
      return;
    }
    setSaving(true);
    try {
      const body = {
        bezeichnung: bezeichnung.trim(),
        fahrzeugId: fahrzeugId.trim(),
        kennzeichen: kennzeichen.trim(),
      };
      if (editingVehicle) {
        const res = await fetch(`${API}/vehicles/${editingVehicle.id}`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Speichern fehlgeschlagen');
      } else {
        const res = await fetch(`${API}/vehicles`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Anlegen fehlgeschlagen');
      }
      closeForm();
      fetchVehicles();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      const res = await fetch(`${API}/vehicles/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Löschen fehlgeschlagen');
      fetchVehicles();
    } catch (e) {
      setError(e.message);
    }
  };

  const openPatrolNameCreate = () => {
    setEditingPatrolName(null);
    setPatrolNameValue('');
    setShowPatrolNameForm(true);
  };
  const openPatrolNameEdit = (pn) => {
    setEditingPatrolName(pn);
    setPatrolNameValue(pn.name || '');
    setShowPatrolNameForm(true);
  };
  const handlePatrolNameSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!patrolNameValue.trim()) {
      setError('Streifenname ist erforderlich.');
      return;
    }
    setSaving(true);
    try {
      if (editingPatrolName) {
        const res = await fetch(`${API}/patrol-names/${editingPatrolName.id}`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify({ name: patrolNameValue.trim() }),
        });
        if (!res.ok) throw new Error((await res.json()).error || 'Speichern fehlgeschlagen');
      } else {
        const res = await fetch(`${API}/patrol-names`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ name: patrolNameValue.trim() }),
        });
        if (!res.ok) throw new Error((await res.json()).error || 'Anlegen fehlgeschlagen');
      }
      setShowPatrolNameForm(false);
      setEditingPatrolName(null);
      setPatrolNameValue('');
      fetchPatrolNames();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };
  const handlePatrolNameDelete = async (id) => {
    setError('');
    try {
      const res = await fetch(`${API}/patrol-names/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Löschen fehlgeschlagen');
      fetchPatrolNames();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleStreifenAppToggle = async (enabled) => {
    setError('');
    setStreifenAppSaving(true);
    try {
      const res = await fetch(`${API}/settings/streifen-app`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ enabled }),
      });
      if (res.status === 403) { navigate('/', { replace: true }); return; }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Speichern fehlgeschlagen');
      setStreifenAppEnabled(!!json.enabled);
    } catch (e) {
      setError(e.message);
    } finally {
      setStreifenAppSaving(false);
    }
  };

  const TABS = [
    { id: 'fahrzeuge', label: 'Fahrzeuge' },
    { id: 'streifen', label: 'Streifen' },
    { id: 'streifen-app', label: 'Streifen-App Verwaltung' },
  ];

  if (!canAccess) return null;

  return (
    <>
      <header className="border-b border-slate-700 bg-slate-800/50 px-6 py-3">
        <h2 className="text-lg font-semibold text-lspd-gold">Administration</h2>
      </header>

      <div className="flex-1 p-6 overflow-auto min-w-0">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="flex gap-2 flex-wrap">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-lspd-blue text-lspd-gold'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 py-2">
            {activeTab === 'fahrzeuge' && (
              <button onClick={openCreate} className="btn-lspd">
                + Fahrzeug anlegen
              </button>
            )}
            {activeTab === 'streifen' && (
              <button onClick={openPatrolNameCreate} className="btn-lspd">
                + Streifenname anlegen
              </button>
            )}
          </div>

          {activeTab === 'streifen-app' && (
            <div className="card-lspd p-6 max-w-md">
              <h3 className="text-lspd-gold font-semibold mb-2">Streifen-App</h3>
              <p className="text-slate-400 text-sm mb-4">
                Wenn aktiviert, wird die Streifen-App auf dem Dashboard angezeigt. Bei Deaktivierung sehen Nutzer die App nicht.
              </p>
              {streifenAppLoading ? (
                <div className="text-slate-400 text-sm">Laden …</div>
              ) : (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={streifenAppEnabled}
                    onClick={() => handleStreifenAppToggle(!streifenAppEnabled)}
                    disabled={streifenAppSaving}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-lspd-gold focus:ring-offset-2 focus:ring-offset-slate-900 disabled:opacity-50 ${
                      streifenAppEnabled ? 'bg-lspd-blue' : 'bg-slate-600'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition-transform ${
                        streifenAppEnabled ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <span className="text-slate-200 text-sm">
                    {streifenAppEnabled ? 'Aktiviert' : 'Deaktiviert'}
                  </span>
                  {streifenAppSaving && <span className="text-slate-500 text-xs">Speichern …</span>}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          {activeTab === 'fahrzeuge' && (
            <>
              {loading ? (
                <div className="p-8 text-center text-slate-400">Laden …</div>
              ) : (
                <div className="card-lspd overflow-hidden w-full">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-700">
                        <th className="text-left px-4 py-3">Fahrzeugbezeichnung</th>
                        <th className="text-left px-4 py-3">Fahrzeug-ID</th>
                        <th className="text-left px-4 py-3">Kennzeichen</th>
                        <th className="text-right px-4 py-3 w-32">Aktionen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vehicles.map((v) => (
                        <tr key={v.id} className="border-b border-slate-700/50 hover:bg-slate-800/50">
                          <td className="px-4 py-3 text-slate-200">{v.bezeichnung}</td>
                          <td className="px-4 py-3 text-slate-400">{v.fahrzeug_id}</td>
                          <td className="px-4 py-3 text-slate-400">{v.kennzeichen}</td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => openEdit(v)}
                              className="px-2 py-1 rounded text-xs bg-slate-700 text-slate-300 hover:bg-slate-600 mr-1"
                            >
                              Bearbeiten
                            </button>
                            <button
                              onClick={() => handleDelete(v.id)}
                              className="px-2 py-1 rounded text-xs bg-red-800/70 text-red-200 hover:bg-red-700"
                            >
                              Löschen
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {vehicles.length === 0 && (
                    <div className="p-8 text-center text-slate-500">Noch keine Fahrzeuge angelegt.</div>
                  )}
                </div>
              )}
            </>
          )}
          {activeTab === 'streifen' && (
            <>
              {loading ? (
                <div className="p-8 text-center text-slate-400">Laden …</div>
              ) : (
                <div className="card-lspd overflow-hidden w-full">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-700">
                        <th className="text-left px-4 py-3">Streifenname</th>
                        <th className="text-right px-4 py-3 w-32">Aktionen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patrolNames.map((pn) => (
                        <tr key={pn.id} className="border-b border-slate-700/50 hover:bg-slate-800/50">
                          <td className="px-4 py-3 text-slate-200">{pn.name}</td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => openPatrolNameEdit(pn)}
                              className="px-2 py-1 rounded text-xs bg-slate-700 text-slate-300 hover:bg-slate-600 mr-1"
                            >
                              Bearbeiten
                            </button>
                            <button
                              onClick={() => handlePatrolNameDelete(pn.id)}
                              className="px-2 py-1 rounded text-xs bg-red-800/70 text-red-200 hover:bg-red-700"
                            >
                              Löschen
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {patrolNames.length === 0 && (
                    <div className="p-8 text-center text-slate-500">Noch keine Streifennamen angelegt.</div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {showPatrolNameForm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => { setShowPatrolNameForm(false); setEditingPatrolName(null); setPatrolNameValue(''); }}
        >
          <div
            className="card-lspd w-full max-w-md p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-lspd-gold mb-4">
              {editingPatrolName ? 'Streifenname bearbeiten' : 'Streifenname anlegen'}
            </h3>
            <form onSubmit={handlePatrolNameSubmit} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Streifenname</label>
                <input
                  type="text"
                  value={patrolNameValue}
                  onChange={(e) => setPatrolNameValue(e.target.value)}
                  className="input-lspd w-full"
                  placeholder="z.B. Streife 1"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-lspd flex-1" disabled={saving}>
                  {saving ? 'Speichern …' : 'Speichern'}
                </button>
                <button type="button" onClick={() => { setShowPatrolNameForm(false); setEditingPatrolName(null); setPatrolNameValue(''); }} className="px-4 py-2 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700">
                  Abbrechen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={closeForm}
        >
          <div
            className="card-lspd w-full max-w-md p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-lspd-gold mb-4">
              {editingVehicle ? 'Fahrzeug bearbeiten' : 'Fahrzeug anlegen'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Fahrzeugbezeichnung</label>
                <input
                  type="text"
                  value={bezeichnung}
                  onChange={(e) => setBezeichnung(e.target.value)}
                  className="input-lspd w-full"
                  placeholder="z.B. Streifenwagen 1"
                />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Fahrzeug-ID</label>
                <input
                  type="text"
                  value={fahrzeugId}
                  onChange={(e) => setFahrzeugId(e.target.value)}
                  className="input-lspd w-full"
                  placeholder="z.B. LSPD-001"
                  disabled={!!editingVehicle}
                />
                {editingVehicle && (
                  <p className="text-xs text-slate-500 mt-1">Fahrzeug-ID kann nicht geändert werden.</p>
                )}
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Kennzeichen</label>
                <input
                  type="text"
                  value={kennzeichen}
                  onChange={(e) => setKennzeichen(e.target.value)}
                  className="input-lspd w-full"
                  placeholder="z.B. LS PD 123"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-lspd flex-1" disabled={saving}>
                  {saving ? 'Speichern …' : 'Speichern'}
                </button>
                <button type="button" onClick={closeForm} className="px-4 py-2 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700">
                  Abbrechen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
