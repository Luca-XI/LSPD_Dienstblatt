import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from '../components/ConfirmModal';

const API = '/api';

export default function Informationen() {
  const { user, getAuthHeaders } = useAuth();
  const navigate = useNavigate();
  const rank = user?.rank != null ? Number(user.rank) : 0;
  const canCreate = rank >= 9 || user?.role === 'admin';
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [ueberschrift, setUeberschrift] = useState('');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [reorderSaving, setReorderSaving] = useState(false);

  const fetchList = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API}/informationen`, { headers: getAuthHeaders() });
      if (res.status === 403) {
        navigate('/', { replace: true });
        return;
      }
      if (!res.ok) throw new Error((await res.json()).error || 'Laden fehlgeschlagen');
      setList(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [navigate]);

  const openCreate = () => {
    setUeberschrift('');
    setText('');
    setError('');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setUeberschrift('');
    setText('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!ueberschrift.trim()) {
      setError('Überschrift ist erforderlich.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API}/informationen`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ ueberschrift: ueberschrift.trim(), text: text.trim() }),
      });
      if (res.status === 403) {
        navigate('/', { replace: true });
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Speichern fehlgeschlagen');
      closeModal();
      fetchList();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setConfirmDelete(null);
    setError('');
    try {
      const res = await fetch(`${API}/informationen/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (res.status === 403) {
        navigate('/', { replace: true });
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Löschen fehlgeschlagen');
      fetchList();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDragStart = (e, item) => {
    setDraggedId(item.id);
    e.dataTransfer.setData('text/plain', String(item.id));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, item) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedId !== item.id) setDragOverId(item.id);
  };

  const handleDragLeave = () => {
    setDragOverId(null);
  };

  const handleDrop = async (e, targetItem) => {
    e.preventDefault();
    setDragOverId(null);
    setDraggedId(null);
    const raw = e.dataTransfer.getData('text/plain');
    const draggedIdNum = raw ? parseInt(raw, 10) : null;
    if (!draggedIdNum || draggedIdNum === targetItem.id) return;
    const fromIndex = list.findIndex((i) => i.id === draggedIdNum);
    const toIndex = list.findIndex((i) => i.id === targetItem.id);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;
    const newList = [...list];
    const [removed] = newList.splice(fromIndex, 1);
    newList.splice(toIndex, 0, removed);
    const newOrder = newList.map((i) => i.id);
    setList(newList);
    setError('');
    setReorderSaving(true);
    try {
      const res = await fetch(`${API}/informationen/reorder`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ order: newOrder }),
      });
      if (res.status === 403) {
        navigate('/', { replace: true });
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Reihenfolge speichern fehlgeschlagen');
    } catch (err) {
      setError(err.message);
      fetchList();
    } finally {
      setReorderSaving(false);
    }
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '–';
    return new Date(dateStr).toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <>
      <header className="border-b border-slate-700 bg-slate-800/50 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-lspd-gold">Informationen</h2>
        {canCreate && (
          <button onClick={openCreate} className="btn-lspd">
            + Information erstellen
          </button>
        )}
      </header>

      <div className="flex-1 p-6 overflow-auto min-w-0">
        <div className="max-w-4xl mx-auto space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          {loading ? (
            <div className="p-8 text-center text-slate-400">Laden …</div>
          ) : list.length === 0 ? (
            <div className="card-lspd p-8 text-center text-slate-500">
              Noch keine Informationen vorhanden.
              {canCreate && ' Klicke auf „Information erstellen“, um eine hinzuzufügen.'}
            </div>
          ) : (
            <div className="space-y-4">
              {reorderSaving && (
                <p className="text-slate-400 text-sm">Reihenfolge wird gespeichert …</p>
              )}
              {list.map((item) => (
                <div
                  key={item.id}
                  className={`card-lspd p-4 border flex flex-col transition-colors ${
                    dragOverId === item.id
                      ? 'border-lspd-gold bg-slate-800/80'
                      : 'border-slate-700'
                  } ${draggedId === item.id ? 'opacity-50' : ''}`}
                  onDragOver={canCreate ? (e) => handleDragOver(e, item) : undefined}
                  onDragLeave={canCreate ? handleDragLeave : undefined}
                  onDrop={canCreate ? (e) => handleDrop(e, item) : undefined}
                >
                  <div className="flex items-start gap-2 mb-2">
                    {canCreate && (
                      <div
                        draggable
                        onDragStart={(e) => handleDragStart(e, item)}
                        onDragEnd={handleDragEnd}
                        className="shrink-0 cursor-grab active:cursor-grabbing p-1 rounded text-slate-500 hover:text-slate-300 hover:bg-slate-700/50 touch-none"
                        title="Zum Verschieben ziehen"
                      >
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                          <path d="M8 6h2V4H8v2zm0 4h2V8H8v2zm0 4h2v-2H8v2zm4-8h2V4h-2v2zm0 4h2V8h-2v2zm0 4h2v-2h-2v2z" />
                        </svg>
                      </div>
                    )}
                    <h3 className="text-lg font-medium text-lspd-gold flex-1 min-w-0">
                      {item.ueberschrift}
                    </h3>
                    {canCreate && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(item)}
                        className="shrink-0 px-2 py-1 rounded text-xs bg-red-800/70 text-red-200 hover:bg-red-700"
                      >
                        Löschen
                      </button>
                    )}
                  </div>
                  <p className="text-slate-300 text-sm whitespace-pre-wrap">
                    {item.text || '–'}
                  </p>
                  <p className="text-slate-500 text-xs mt-2">
                    {formatDate(item.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {confirmDelete && (
        <ConfirmModal
          title="Information löschen"
          message={`„${confirmDelete.ueberschrift}" wirklich löschen?`}
          confirmText="Löschen"
          confirmColor="red"
          onConfirm={() => handleDelete(confirmDelete.id)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {showModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={closeModal}
        >
          <div
            className="card-lspd w-full max-w-lg p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-lspd-gold mb-4">
              Information erstellen
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">
                  Überschrift
                </label>
                <input
                  type="text"
                  value={ueberschrift}
                  onChange={(e) => setUeberschrift(e.target.value)}
                  className="input-lspd w-full"
                  placeholder="z. B. Wichtiger Hinweis"
                  maxLength={255}
                />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">
                  Text
                </label>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="input-lspd w-full min-h-[120px] resize-y"
                  placeholder="Inhalt der Information …"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="btn-lspd flex-1"
                  disabled={saving || !ueberschrift.trim()}
                >
                  {saving ? 'Speichern …' : 'Speichern'}
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700"
                >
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
