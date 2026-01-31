import { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRanks } from '../context/RanksContext';
import ConfirmModal from './ConfirmModal';

export default function DashboardLayout() {
  const { user, logout, viewMode, toggleViewMode, hasFrakverwaltung, effectiveRole } = useAuth();
  const { getRankName } = useRanks();
  const navigate = useNavigate();
  const rank = user?.rank != null ? Number(user.rank) : 0;
  const canManageUsers = rank >= 10 || effectiveRole === 'admin';
  const canViewLogs = rank >= 11 || effectiveRole === 'admin';
  const [logoError, setLogoError] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }) =>
    'block px-4 py-3 rounded-lg text-sm font-medium transition-colors ' +
    (isActive
      ? 'bg-lspd-blue text-lspd-gold border-l-2 border-lspd-gold'
      : 'text-slate-400 hover:bg-slate-800 hover:text-white');

  return (
    <div className="min-h-screen flex">
      <aside className="w-56 shrink-0 border-r border-slate-700 bg-slate-900/80 flex flex-col">
        <div className="p-4 border-b border-slate-700">
          {logoError ? (
            <h1 className="text-lg font-bold text-lspd-gold">LSPD Dienstblatt</h1>
          ) : (
            <img
              src="/lspd-logo.png"
              alt="LSPD Dienstblatt"
              className="w-full h-auto max-h-28 object-contain object-center mx-auto block"
              onError={() => setLogoError(true)}
            />
          )}
        </div>
        <nav className="p-3 space-y-1 flex-1">
          <NavLink to="/" end className={navLinkClass}>
            Dienstblatt
          </NavLink>
          <NavLink to="/mitglieder" className={navLinkClass}>
            Mitgliederliste
          </NavLink>
          {canManageUsers && (
            <>
              <NavLink to="/zeitstempelung" className={navLinkClass}>
                Zeitstempelung
              </NavLink>
              <NavLink to="/benutzer" className={navLinkClass}>
                Benutzerverwaltung
              </NavLink>
              <NavLink to="/administration" className={navLinkClass}>
                Administration
              </NavLink>
            </>
          )}
          <NavLink to="/informationen" className={navLinkClass}>
            Informationen
          </NavLink>
          {canViewLogs && (
            <NavLink to="/logs" className={navLinkClass}>
              Logs
            </NavLink>
          )}
        </nav>
        <div className="p-3 border-t border-slate-700">
          <p className="text-xs text-slate-500 truncate px-2" title={user?.displayName || user?.username}>
            {user?.displayName || user?.username}
          </p>
          {rank >= 1 && (
            <p className={`text-xs px-2 font-medium ${rank >= 10 ? 'text-red-500' : 'text-lspd-gold'}`} title={`Rang ${rank}`}>
              {getRankName(rank)}
            </p>
          )}
          {hasFrakverwaltung && (
            <button
              onClick={toggleViewMode}
              className={`mt-2 w-full py-2 text-xs font-medium rounded transition-colors ${
                viewMode === 'admin'
                  ? 'bg-lspd-gold text-slate-900 hover:bg-yellow-500'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
              title={viewMode === 'admin' ? 'Zu User-Ansicht wechseln' : 'Zu Admin-Ansicht wechseln'}
            >
              {viewMode === 'admin' ? '👁️ Admin-Ansicht' : '👤 User-Ansicht'}
            </button>
          )}
          <button
            onClick={handleLogout}
            className="mt-2 w-full btn-lspd py-2 text-sm"
          >
            Abmelden
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">
        <Outlet />
      </main>

      {showLogoutConfirm && (
        <ConfirmModal
          title="Abmelden"
          message="Möchtest du dich wirklich abmelden?"
          confirmText="Abmelden"
          confirmColor="red"
          onConfirm={confirmLogout}
          onCancel={() => setShowLogoutConfirm(false)}
        />
      )}
    </div>
  );
}
