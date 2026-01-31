import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRanks } from '../context/RanksContext';
import { io } from 'socket.io-client';

const API = '/api';

export default function MemberList() {
  const { getAuthHeaders, token } = useAuth();
  const { getRankName } = useRanks();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchMembers();
  }, []);

  useEffect(() => {
    if (!token) return;
    const socket = io({ auth: { token } });
    socket.on('members:changed', () => {
      fetchMembers();
    });
    return () => {
      socket.off('members:changed');
      socket.disconnect();
    };
  }, [token]);

  const fetchMembers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API}/members`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error((await res.json()).error || 'Laden fehlgeschlagen');
      setMembers(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <header className="border-b border-slate-700 bg-slate-800/50 px-6 py-3">
        <h2 className="text-lg font-semibold text-lspd-gold">Mitgliederliste</h2>
      </header>

      <div className="flex-1 p-6 overflow-auto min-w-0">
        <div className="w-full max-w-2xl">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          {loading ? (
            <div className="p-8 text-center text-slate-400">Laden …</div>
          ) : (
            <div className="card-lspd overflow-hidden w-full">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-700">
                    <th className="text-left px-4 py-3">Vorname</th>
                    <th className="text-left px-4 py-3">Nachname</th>
                    <th className="text-left px-4 py-3">Rang</th>
                    <th className="text-left px-4 py-3">Telefonnummer</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m, i) => {
                    const rank = m.rank != null ? Number(m.rank) : 0;
                    const isHighRank = rank >= 10;
                    return (
                      <tr key={i} className="border-b border-slate-700/50 hover:bg-slate-800/50">
                        <td className="px-4 py-3 text-slate-200">{m.first_name || '–'}</td>
                        <td className="px-4 py-3 text-slate-200">{m.last_name || '–'}</td>
                        <td className={`px-4 py-3 font-medium ${isHighRank ? 'text-red-500' : 'text-slate-400'}`}>
                          {getRankName(m.rank)}
                        </td>
                        <td className="px-4 py-3 text-slate-400">{m.phone || '–'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {members.length === 0 && (
                <div className="p-8 text-center text-slate-500">Keine Mitglieder.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
