import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../hooks/useSocket';
import ClockedInUsers from '../components/ClockedInUsers';
import AnnouncementBox from '../components/AnnouncementBox';
import StreifenApp from '../components/StreifenApp';
import ConfirmModal from '../components/ConfirmModal';

const API = '/api';

export default function Dashboard() {
  const { user, getAuthHeaders } = useAuth();
  const { on } = useSocket();
  const [isClockedIn, setIsClockedIn] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);
  const [streifenAppEnabled, setStreifenAppEnabled] = useState(true);

  const rank = user?.rank != null ? Number(user.rank) : 0;
  const canUsePager = rank >= 8 || user?.role === 'admin';
  const canClockOutAll = rank >= 7 || user?.role === 'admin';

  const fetchStampStatus = useCallback(async () => {
    const res = await fetch(`${API}/time-stamps/status`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      setIsClockedIn(data.lastType === 'start');
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    fetchStampStatus();
  }, [fetchStampStatus]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/settings/streifen-app`, { headers: getAuthHeaders() })
      .then((res) => res.ok ? res.json() : null)
      .then((data) => {
        if (!cancelled && data != null) setStreifenAppEnabled(!!data.enabled);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [getAuthHeaders]);

  useEffect(() => {
    const unsub = on('settings:streifen-app', (data) => setStreifenAppEnabled(!!data?.enabled));
    return () => unsub?.();
  }, [on]);

  const handleStamp = () => {
    const action = isClockedIn ? 'Ausstempeln' : 'Einstempeln';
    setConfirmModal({
      title: action,
      message: `Möchtest du dich jetzt ${action.toLowerCase()}?`,
      confirmText: action,
      confirmColor: isClockedIn ? 'red' : 'green',
      onConfirm: async () => {
        setConfirmModal(null);
        const res = await fetch(`${API}/time-stamps`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({}),
        });
        if (!res.ok) throw new Error((await res.json()).error || 'Stempel fehlgeschlagen');
        const data = await res.json();
        setIsClockedIn(data.type === 'start');
      },
    });
  };

  const handleClockOutAll = () => {
    setConfirmModal({
      title: 'Alle Ausstempeln',
      message: 'Alle eingestempelten Benutzer jetzt ausstempeln? Diese Aktion kann nicht rückgängig gemacht werden.',
      confirmText: 'Alle Ausstempeln',
      confirmColor: 'red',
      onConfirm: async () => {
        setConfirmModal(null);
        try {
          const res = await fetch(`${API}/time-stamps/clock-out-all`, {
            method: 'POST',
            headers: getAuthHeaders(),
          });
          if (!res.ok) throw new Error((await res.json()).error || 'Alle Ausstempeln fehlgeschlagen');
          setIsClockedIn(false);
        } catch (err) {
          alert(err.message);
        }
      },
    });
  };

  const handlePager = async () => {
    try {
      const res = await fetch(`${API}/pager`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Pager fehlgeschlagen');
    } catch (err) {
      alert(err.message);
    }
  };

  useEffect(() => {
    const handlePagerAlert = (data) => {
      const audio = new Audio('/pager-sound.mp3');
      audio.volume = 0.7;
      audio.play().catch(err => console.error('Sound konnte nicht abgespielt werden:', err));
      
      const notification = document.createElement('div');
      notification.className = 'fixed top-4 right-4 bg-red-600 text-white px-8 py-6 rounded-lg shadow-2xl z-50 animate-pulse';
      notification.innerHTML = `<div class="text-2xl font-bold mb-2">🚨 PAGER</div><div class="text-lg">${data.sender || 'Unbekannt'}</div>`;
      document.body.appendChild(notification);
      
      setTimeout(() => {
        notification.remove();
      }, 5000);
    };

    const unsub = on('pager:alert', handlePagerAlert);
    return () => unsub?.();
  }, [on]);

  return (
    <>
      <header className="border-b border-slate-700 bg-slate-800/50 px-6 py-3 flex flex-wrap items-center justify-end gap-4">
        {canUsePager && isClockedIn && (
          <button
            onClick={handlePager}
            className="px-4 py-2 rounded-lg bg-orange-600/80 text-white hover:bg-orange-500 text-sm font-medium"
          >
            🚨 Pager
          </button>
        )}
        <button
          onClick={handleStamp}
          className={
            isClockedIn
              ? 'px-4 py-2 rounded-lg bg-red-800/80 text-red-100 hover:bg-red-700 text-sm font-medium'
              : 'px-4 py-2 rounded-lg bg-green-800/80 text-green-100 hover:bg-green-700 text-sm font-medium'
          }
        >
          {isClockedIn ? 'Ausstempeln' : 'Einstempeln'}
        </button>
        {canClockOutAll && (
          <button
            onClick={handleClockOutAll}
            className="px-4 py-2 rounded-lg text-white text-sm font-medium hover:opacity-90"
            style={{ backgroundColor: 'rgb(255, 0, 0)' }}
          >
            Alle Ausstempeln
          </button>
        )}
      </header>

      <div className="flex-1 p-6 overflow-auto">
        <div className="w-full space-y-6">
          <AnnouncementBox />

          {streifenAppEnabled && <StreifenApp />}

          <ClockedInUsers />
        </div>
      </div>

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
