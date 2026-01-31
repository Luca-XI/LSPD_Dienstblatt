import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { io } from 'socket.io-client';

const API = '/api';

export default function AnnouncementBox() {
  const { user, getAuthHeaders, token } = useAuth();
  const [announcement, setAnnouncement] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState('');
  
  const rank = user?.rank != null ? Number(user.rank) : 0;
  const canEdit = rank >= 8 || user?.role === 'admin';

  const fetchAnnouncement = async () => {
    try {
      const res = await fetch(`${API}/announcement`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setAnnouncement(data.content || '');
      }
    } catch (err) {
      console.error('Fehler beim Laden der Ankündigung:', err);
    }
  };

  useEffect(() => {
    fetchAnnouncement();
  }, []);

  useEffect(() => {
    if (!token) return;
    const socket = io({ auth: { token } });
    socket.on('announcement:updated', (data) => {
      const newContent = data.content || '';
      const hasChanged = newContent !== announcement && newContent.trim() !== '';
      
      setAnnouncement(newContent);
      
      if (hasChanged) {
        const audio = new Audio('/announcement-sound.mp3');
        audio.volume = 0.6;
        audio.play().catch(err => console.error('Sound konnte nicht abgespielt werden:', err));
        
        const notification = document.createElement('div');
        notification.className = 'fixed top-4 right-4 bg-blue-600 text-white px-6 py-4 rounded-lg shadow-lg z-50';
        notification.innerHTML = '<strong>📢 Neue Ankündigung</strong>';
        document.body.appendChild(notification);
        
        setTimeout(() => {
          notification.remove();
        }, 4000);
      }
    });
    return () => {
      socket.off('announcement:updated');
      socket.disconnect();
    };
  }, [token, announcement]);

  const handleEdit = () => {
    setEditText(announcement);
    setIsEditing(true);
  };

  const handleSave = async () => {
    try {
      const res = await fetch(`${API}/announcement`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ content: editText }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Speichern fehlgeschlagen');
      setAnnouncement(editText);
      setIsEditing(false);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditText('');
  };

  const handleDelete = async () => {
    try {
      const res = await fetch(`${API}/announcement`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ content: '' }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Löschen fehlgeschlagen');
      setAnnouncement('');
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="card-lspd overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-600 flex justify-between items-center">
        <h3 className="text-lspd-gold font-semibold">Ankündigung</h3>
        {canEdit && !isEditing && (
          <div className="flex gap-2">
            <button
              onClick={handleEdit}
              className="px-3 py-1.5 rounded-lg bg-blue-600/80 text-white hover:bg-blue-500 text-xs font-medium transition-colors"
            >
              ✏️ Bearbeiten
            </button>
            {announcement && (
              <button
                onClick={handleDelete}
                className="px-3 py-1.5 rounded-lg bg-red-600/80 text-white hover:bg-red-500 text-xs font-medium transition-colors"
              >
                🗑️ Löschen
              </button>
            )}
          </div>
        )}
      </div>
      <div className="p-4">
        {isEditing ? (
          <div className="space-y-3">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="input-lspd w-full min-h-[100px] resize-y"
              placeholder="Ankündigung eingeben..."
            />
            <div className="flex gap-2">
              <button onClick={handleSave} className="btn-lspd text-sm px-3 py-1">
                Speichern
              </button>
              <button
                onClick={handleCancel}
                className="px-3 py-1 text-sm rounded bg-slate-700 text-slate-300 hover:bg-slate-600"
              >
                Abbrechen
              </button>
            </div>
          </div>
        ) : (
          <div className="text-slate-300 text-sm whitespace-pre-wrap min-h-[60px]">
            {announcement || (
              <span className="text-slate-500 italic">Keine Ankündigung vorhanden</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
