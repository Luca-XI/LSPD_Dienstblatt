import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  if (isAuthenticated) return <Navigate to="/" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await login(firstName, lastName, password);
      navigate(data.user?.mustChangePassword ? '/passwort-aendern' : '/', { replace: true });
    } catch (err) {
      setError(err.message || 'Login fehlgeschlagen');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-lspd-dark via-lspd-blue/20 to-lspd-dark">
      <div className="card-lspd p-8 w-full max-w-md">
        <div className="text-center mb-8">
          {logoError ? (
            <h1 className="text-2xl font-bold text-lspd-gold tracking-wide">LSPD Dienstblatt</h1>
          ) : (
            <img
              src="/lspd-logo.png"
              alt="LSPD"
              className="w-full h-auto max-h-56 object-contain object-center mx-auto"
              onError={() => setLogoError(true)}
            />
          )}
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Vorname</label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="input-lspd"
              placeholder="Vorname"
              required
              autoComplete="given-name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Nachname</label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="input-lspd"
              placeholder="Nachname"
              autoComplete="family-name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Passwort</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-lspd"
              placeholder="Passwort"
              required
              autoComplete="current-password"
            />
          </div>
          <button type="submit" className="btn-lspd w-full py-3" disabled={loading}>
            {loading ? 'Anmelden …' : 'Anmelden'}
          </button>
        </form>
      </div>
    </div>
  );
}
