import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ChangePassword() {
  const { changePassword } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('Das neue Passwort muss mindestens 6 Zeichen haben.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Neues Passwort und Bestätigung stimmen nicht überein.');
      return;
    }
    setLoading(true);
    try {
      await changePassword(currentPassword, newPassword);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Passwort konnte nicht geändert werden.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-lspd-dark">
      <div className="card-lspd w-full max-w-md p-8 shadow-2xl">
        <h1 className="text-xl font-bold text-lspd-gold mb-2">Passwort ändern</h1>
        <p className="text-slate-400 text-sm mb-6">
          Beim ersten Einloggen musst du dein Passwort auf ein eigenes ändern. (Erstes Mal: aktuelles Passwort = <strong className="text-lspd-gold">LSPD123</strong>)
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm text-slate-400 mb-1">Aktuelles Passwort</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="input-lspd"
              placeholder="LSPD123 (beim ersten Mal)"
              required
              autoComplete="current-password"
            />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Neues Passwort</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input-lspd"
              placeholder="Mindestens 6 Zeichen"
              required
              minLength={6}
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Neues Passwort bestätigen</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="input-lspd"
              placeholder="Wiederholen"
              required
              minLength={6}
              autoComplete="new-password"
            />
          </div>
          <button type="submit" className="btn-lspd w-full py-3" disabled={loading}>
            {loading ? 'Wird geändert …' : 'Passwort ändern'}
          </button>
        </form>
      </div>
    </div>
  );
}
