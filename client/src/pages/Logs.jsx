import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { io } from 'socket.io-client';

const API = '/api';

const CATEGORIES = [
  { id: 'pager', label: 'Pager' },
  { id: 'announcement', label: 'Ankündigungen' },
];

export default function Logs() {
  const { user, getAuthHeaders, token } = useAuth();
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeCategory, setActiveCategory] = useState('pager');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [filterSearch, setFilterSearch] = useState('');

  const rank = user?.rank != null ? Number(user.rank) : 0;
  const canViewLogs = rank >= 11 || user?.role === 'admin';

  useEffect(() => {
    if (!canViewLogs) {
      navigate('/', { replace: true });
      return;
    }
    fetchLogs(activeCategory);
  }, [canViewLogs, navigate, activeCategory, filterFrom, filterTo, filterSearch]);

  useEffect(() => {
    if (!canViewLogs || !token) return;
    const socket = io({ auth: { token } });
    
    socket.on('pager:alert', () => {
      if (activeCategory === 'all' || activeCategory === 'pager') {
        fetchLogs(activeCategory);
      }
    });
    
    socket.on('announcement:updated', () => {
      if (activeCategory === 'all' || activeCategory === 'announcement') {
        fetchLogs(activeCategory);
      }
    });
    
    return () => {
      socket.off('pager:alert');
      socket.off('announcement:updated');
      socket.disconnect();
    };
  }, [canViewLogs, token, activeCategory]);

  const fetchLogs = async (category) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (category !== 'all') params.set('category', category);
      if (filterFrom) params.set('from', filterFrom);
      if (filterTo) params.set('to', filterTo);
      if (filterSearch.trim()) params.set('search', filterSearch.trim());
      const url = `${API}/logs${params.toString() ? '?' + params.toString() : ''}`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      if (res.status === 403) {
        navigate('/', { replace: true });
        return;
      }
      if (!res.ok) throw new Error((await res.json()).error || 'Laden fehlgeschlagen');
      setLogs(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '–';
    const date = new Date(dateStr);
    return date.toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <>
      <header className="border-b border-slate-700 bg-slate-800/50 px-6 py-3">
        <h2 className="text-lg font-semibold text-lspd-gold">System-Logs</h2>
      </header>

      <div className="flex-1 p-6 overflow-auto">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="flex gap-2 flex-wrap">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeCategory === cat.id
                    ? 'bg-lspd-blue text-lspd-gold'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 py-2">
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
              Suche
              <input
                type="text"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                placeholder="Aktion, Benutzer, Details …"
                className="input-lspd py-1.5 text-sm min-w-[180px]"
              />
            </label>
            {(filterFrom || filterTo || filterSearch.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setFilterFrom('');
                  setFilterTo('');
                  setFilterSearch('');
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

          <div className="card-lspd overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-slate-400">Laden …</div>
            ) : logs.length === 0 ? (
              <div className="p-8 text-center text-slate-400">Keine Logs vorhanden</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-700">
                      <th className="text-left px-4 py-3">Aktion</th>
                      <th className="text-left px-4 py-3">Benutzer</th>
                      <th className="text-left px-4 py-3">Details</th>
                      <th className="text-left px-4 py-3">Zeitpunkt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id} className="border-b border-slate-700/50 hover:bg-slate-800/50">
                        <td className="px-4 py-3 text-slate-300">{log.action}</td>
                        <td className="px-4 py-3 text-slate-400">{log.user_name || '–'}</td>
                        <td className="px-4 py-3 text-slate-500 max-w-xs truncate" title={log.details || ''}>
                          {log.details || '–'}
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
