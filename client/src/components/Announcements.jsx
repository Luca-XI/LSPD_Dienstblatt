import { useState } from 'react';

export default function Announcements({ items, onAdd }) {
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSending(true);
    try {
      await onAdd(content.trim());
      setContent('');
    } finally {
      setSending(false);
    }
  };

  const formatDate = (str) => {
    if (!str) return '';
    const d = new Date(str);
    return d.toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="card-lspd overflow-hidden">
      <h2 className="px-4 py-3 border-b border-slate-600 text-lspd-gold font-semibold">
        Ankündigungen
      </h2>
      <form onSubmit={handleSubmit} className="p-4 border-b border-slate-700">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Neue Ankündigung …"
          rows={2}
          className="input-lspd text-sm resize-none"
        />
        <button
          type="submit"
          className="btn-lspd mt-2 py-1.5 text-sm w-full"
          disabled={!content.trim() || sending}
        >
          {sending ? 'Senden …' : 'Senden'}
        </button>
      </form>
      <div className="max-h-80 overflow-y-auto">
        {items.length === 0 ? (
          <div className="p-4 text-slate-500 text-sm">Noch keine Ankündigungen.</div>
        ) : (
          <ul className="divide-y divide-slate-700">
            {items.map((a) => (
              <li key={a.id} className="px-4 py-3 text-sm">
                <p className="text-slate-200 whitespace-pre-wrap">{a.content}</p>
                <p className="text-slate-500 text-xs mt-1">
                  {a.author_name || 'Unbekannt'} · {formatDate(a.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
