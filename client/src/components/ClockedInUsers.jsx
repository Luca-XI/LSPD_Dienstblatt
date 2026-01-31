import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRanks } from '../context/RanksContext';
import { io } from 'socket.io-client';

const API = '/api';

export default function ClockedInUsers() {
  const { getAuthHeaders, token } = useAuth();
  const { getRankName } = useRanks();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchClockedInUsers = async () => {
    try {
      const res = await fetch(`${API}/clocked-in-users`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setUsers(data);
      }
    } catch (err) {
      console.error('Fehler beim Laden der eingestempelten User:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClockedInUsers();
  }, []);

  useEffect(() => {
    if (!token) return;
    const socket = io({ auth: { token } });
    socket.on('timestamps:changed', () => {
      fetchClockedInUsers();
    });
    socket.on('users:changed', () => {
      fetchClockedInUsers();
    });
    return () => {
      socket.off('timestamps:changed');
      socket.off('users:changed');
      socket.disconnect();
    };
  }, [token]);

  return (
    <div className="card-lspd overflow-hidden">
      <h3 className="px-4 py-3 border-b border-slate-600 text-lspd-gold font-semibold">
        Im Dienst ({users.length})
      </h3>
      <div className="p-4">
        {loading ? (
          <div className="text-center text-slate-400 py-4">Laden …</div>
        ) : users.length === 0 ? (
          <div className="text-center text-slate-400 py-4">Niemand eingestempelt</div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {users.map((u) => {
              const rank = u.rank != null ? Number(u.rank) : 0;
              const isHighRank = rank >= 10;
              return (
                <div
                  key={u.id}
                  className="p-3 bg-slate-800/50 rounded-lg border border-slate-700 hover:border-slate-600 transition-colors"
                >
                  <div className="grid grid-cols-3 gap-4 items-center">
                    <p className="text-slate-200 font-medium truncate" title={`${u.first_name} ${u.last_name}`}>
                      {u.first_name} {u.last_name}
                    </p>
                    <p className={`text-center font-medium text-sm ${isHighRank ? 'text-red-500' : 'text-lspd-gold'}`}>
                      {getRankName(u.rank)}
                    </p>
                    <p className="text-slate-200 font-medium text-right truncate" title={u.phone || ''}>
                      {u.phone || '–'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
