import { useState, useEffect } from 'react';
import { useRanks } from '../context/RanksContext';

const DEFAULT_RANK = 3;

export default function UserFormModal({ user, currentUser, onSave, onClose }) {
  const { RANK_OPTIONS } = useRanks();
  const isEdit = !!user;
  const isEditingSelf = isEdit && currentUser && user.id === currentUser.id;
  const myRank = currentUser?.rank != null ? Number(currentUser.rank) : 0;
  const canAssignRank10Plus = currentUser?.role === 'admin' || myRank >= 11;
  const rankOptions = isEditingSelf ? RANK_OPTIONS : (canAssignRank10Plus ? RANK_OPTIONS : RANK_OPTIONS.filter((o) => o.value < 10));
  const [firstName, setFirstName] = useState(user?.first_name ?? '');
  const [lastName, setLastName] = useState(user?.last_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [rank, setRank] = useState(user?.rank ?? DEFAULT_RANK);
  const [profileId, setProfileId] = useState(user?.profile_id ?? '');
  const [discordId, setDiscordId] = useState('');
  const [role, setRole] = useState(user?.role ?? 'member');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setFirstName(user.first_name ?? '');
      setLastName(user.last_name ?? '');
      setPhone(user.phone ?? '');
      setEmail(user.email ?? '');
      setRank(user.rank ?? DEFAULT_RANK);
      setProfileId(user.profile_id ?? '');
      setRole(user.role ?? 'member');
    }
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isEdit && (!firstName?.trim() || !lastName?.trim())) {
      setError('Vorname und Nachname erforderlich (für Anmeldung).');
      return;
    }
    setSaving(true);
    try {
      const data = {
        firstName: firstName.trim() || undefined,
        lastName: lastName.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        rank: Number(rank) || 0,
        profileId: profileId.trim() || undefined,
        role,
        discordId: discordId.trim() || undefined,
      };
      await onSave(data);
      onClose();
    } catch (e) {
      setError(e.message || 'Speichern fehlgeschlagen');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto" onClick={onClose}>
      <div className="card-lspd w-full max-w-md p-6 shadow-2xl my-8" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-lspd-gold mb-4">
          {isEdit ? 'Benutzer bearbeiten' : 'Benutzer anlegen'}
        </h2>
        {!isEdit && (
          <p className="text-slate-400 text-sm mb-4">
            Erstes Einloggen: Vorname + Nachname + Passwort <strong className="text-lspd-gold">LSPD123</strong>
          </p>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-2 rounded bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm text-slate-400 mb-1">Vorname</label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="input-lspd"
                placeholder="Vorname"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Nachname</label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="input-lspd"
                placeholder="Nachname"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">E-Mail</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-lspd"
              placeholder="name@beispiel.de"
            />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Telefonnummer</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="input-lspd"
              placeholder="z. B. 0123 456789"
            />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">
              Rang (10+ = Benutzerverwaltung, nur ab Rang 11 vergebbar)
            </label>
            <select
              value={rank}
              onChange={(e) => setRank(Number(e.target.value))}
              className="input-lspd"
              disabled={isEditingSelf}
              title={isEditingSelf ? 'Den eigenen Rang kannst du nicht ändern' : undefined}
            >
              {rankOptions.map(({ value, label }) => (
                <option key={value} value={value}>{value} – {label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Profil ID</label>
            <input
              type="text"
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              className="input-lspd"
              placeholder="Profil ID"
            />
          </div>
          {!isEdit && (
            <div>
              <label className="block text-sm text-slate-400 mb-1">
                Discord ID <span className="text-slate-500">(optional – sendet Zugangsdaten per DM)</span>
              </label>
              <input
                type="text"
                value={discordId}
                onChange={(e) => setDiscordId(e.target.value)}
                className="input-lspd"
                placeholder="z.B. 123456789012345678"
              />
            </div>
          )}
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
