import { createContext, useContext, useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const RanksContext = createContext(null);

export function RanksProvider({ children }) {
  const { token } = useAuth();
  const [ranks, setRanks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const authToken = token || localStorage.getItem('lspd_token');
    if (!authToken) {
      setRanks([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetch('/api/ranks', {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setRanks(list);
      })
      .catch(() => setRanks([]))
      .finally(() => setLoading(false));

    const socket = io({ auth: { token: authToken } });
    socket.on('ranks:data', (data) => {
      if (Array.isArray(data)) setRanks(data);
    });

    return () => {
      socket.off('ranks:data');
      socket.disconnect();
    };
  }, [token]);

  const ranksMap = ranks.reduce((acc, r) => {
    const value = r.rank_value ?? r.rankValue;
    const name = r.rank_name ?? r.rankName;
    if (value !== undefined && value !== null && name != null) {
      acc[Number(value)] = String(name);
    }
    return acc;
  }, {});

  const getRankName = (rank) => {
    if (rank == null || rank === '') return '–';
    const num = Number(rank);
    return ranksMap[num] ?? ranksMap[String(num)] ?? `Rang ${num}`;
  };

  const RANK_OPTIONS = ranks.map((r) => {
    const value = r.rank_value ?? r.rankValue;
    const label = r.rank_name ?? r.rankName;
    return { value, label };
  }).filter((o) => o.value !== undefined && o.label != null);
  const rankValues = ranks.map((r) => r.rank_value ?? r.rankValue).filter((v) => v !== undefined && v !== null);
  const MAX_RANK = rankValues.length > 0 ? Math.max(...rankValues) : 12;
  const MIN_RANK = rankValues.length > 0 ? Math.min(...rankValues) : 0;

  return (
    <RanksContext.Provider value={{ ranks, getRankName, RANK_OPTIONS, MAX_RANK, MIN_RANK, loading }}>
      {children}
    </RanksContext.Provider>
  );
}

export function useRanks() {
  const ctx = useContext(RanksContext);
  if (!ctx) throw new Error('useRanks muss innerhalb von RanksProvider verwendet werden');
  return ctx;
}
