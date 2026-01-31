import { useState } from 'react';

export default function DienstblattTable({ data, filterDate, onUpdate, onDelete }) {
  const [editingId, setEditingId] = useState(null);
  const filtered = filterDate
    ? data.filter((row) => (row.date ? String(row.date).slice(0, 10) : '') === filterDate)
    : data;
  const byShift = filtered.reduce((acc, row) => {
    if (!acc[row.shift]) acc[row.shift] = [];
    acc[row.shift].push(row);
    return acc;
  }, {});

  const handleSaveEdit = async (id, row) => {
    await onUpdate(id, {
      date: row.date,
      shift: row.shift,
      officerName: row.officer_name,
      rank: row.rank || '',
      notes: row.notes || '',
    });
    setEditingId(null);
  };

  if (filtered.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400">
        Keine Einträge für dieses Datum. Füge einen neuen Eintrag hinzu.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      {Object.entries(byShift).map(([shift, rows]) => (
        <div key={shift} className="border-b border-slate-700 last:border-0">
          <h3 className="px-4 py-2 bg-slate-800/80 text-lspd-gold font-medium text-sm">
            Schicht: {shift}
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700">
                <th className="text-left px-4 py-2">Beamter</th>
                <th className="text-left px-4 py-2">Rang</th>
                <th className="text-left px-4 py-2">Notizen</th>
                <th className="w-24 px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                editingId === row.id ? (
                  <EditRow
                    key={row.id}
                    row={row}
                    onSave={(updated) => handleSaveEdit(row.id, updated)}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <tr
                    key={row.id}
                    className="border-b border-slate-700/50 hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-2 font-medium">{row.officer_name}</td>
                    <td className="px-4 py-2 text-slate-400">{row.rank || '–'}</td>
                    <td className="px-4 py-2 text-slate-400 max-w-xs truncate">
                      {row.notes || '–'}
                    </td>
                    <td className="px-4 py-2 flex gap-1">
                      <button
                        onClick={() => setEditingId(row.id)}
                        className="text-lspd-gold hover:underline text-xs"
                      >
                        Bearbeiten
                      </button>
                      <button
                        onClick={() => onDelete(row.id)}
                        className="text-red-400 hover:underline text-xs"
                      >
                        Löschen
                      </button>
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function EditRow({ row, onSave, onCancel }) {
  const [date, setDate] = useState(row.date);
  const [shift, setShift] = useState(row.shift);
  const [officerName, setOfficerName] = useState(row.officer_name);
  const [rank, setRank] = useState(row.rank || '');
  const [notes, setNotes] = useState(row.notes || '');

  return (
    <tr className="border-b border-slate-700 bg-slate-800/80">
      <td colSpan={4} className="px-4 py-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-lspd text-sm"
          />
          <input
            type="text"
            value={shift}
            onChange={(e) => setShift(e.target.value)}
            placeholder="Schicht"
            className="input-lspd text-sm"
          />
          <input
            type="text"
            value={officerName}
            onChange={(e) => setOfficerName(e.target.value)}
            placeholder="Beamter"
            className="input-lspd text-sm"
          />
          <input
            type="text"
            value={rank}
            onChange={(e) => setRank(e.target.value)}
            placeholder="Rang"
            className="input-lspd text-sm"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notizen"
            className="input-lspd text-sm sm:col-span-2"
          />
        </div>
        <div className="flex gap-2 mt-2">
          <button
            onClick={() => onSave({ date, shift, officerName, rank, notes })}
            className="btn-lspd py-1.5 text-sm"
          >
            Speichern
          </button>
          <button
            onClick={onCancel}
            className="px-4 py-1.5 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700 text-sm"
          >
            Abbrechen
          </button>
        </div>
      </td>
    </tr>
  );
}
