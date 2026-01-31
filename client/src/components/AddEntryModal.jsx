import { useState } from 'react';

export default function AddEntryModal({ defaultDate, onSave, onClose }) {
  const [date, setDate] = useState(defaultDate);
  const [shift, setShift] = useState('');
  const [officerName, setOfficerName] = useState('');
  const [rank, setRank] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!date || !shift?.trim() || !officerName?.trim()) {
      setError('Datum, Schicht und Name sind Pflicht.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave({ date, shift: shift.trim(), officerName: officerName.trim(), rank: rank.trim() || undefined, notes: notes.trim() || undefined });
      onClose();
    } catch (err) {
      setError(err.message || 'Speichern fehlgeschlagen');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="card-lspd w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-lspd-gold mb-4">Neuer Dienstplan-Eintrag</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-2 rounded bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm text-slate-400 mb-1">Datum</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input-lspd" required />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Schicht</label>
            <input
              type="text"
              value={shift}
              onChange={(e) => setShift(e.target.value)}
              placeholder="z.B. Frühschicht, Spätschicht"
              className="input-lspd"
              required
            />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Beamter</label>
            <input
              type="text"
              value={officerName}
              onChange={(e) => setOfficerName(e.target.value)}
              placeholder="Name des Beamten"
              className="input-lspd"
              required
            />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Rang (optional)</label>
            <input
              type="text"
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              placeholder="z.B. Officer, Sergeant"
              className="input-lspd"
            />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Notizen (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notizen"
              className="input-lspd"
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button type="submit" className="btn-lspd flex-1" disabled={saving}>
              {saving ? 'Speichern …' : 'Speichern'}
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700">
              Abbrechen
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
