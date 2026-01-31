import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import DashboardLayout from './components/DashboardLayout';
import Dashboard from './pages/Dashboard';
import UserManagement from './pages/UserManagement';
import MemberList from './pages/MemberList';
import Zeitstempelung from './pages/Zeitstempelung';
import Logs from './pages/Logs';
import Administration from './pages/Administration';
import Informationen from './pages/Informationen';
import ChangePassword from './pages/ChangePassword';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();
  const mustChangePassword = user?.mustChangePassword === true;
  const isChangePasswordPage = location.pathname === '/passwort-aendern';

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-lspd-gold text-lg">Laden …</div>
      </div>
    );
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (mustChangePassword && !isChangePasswordPage) {
    return <Navigate to="/passwort-aendern" replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/passwort-aendern"
        element={
          <ProtectedRoute>
            <ChangePassword />
          </ProtectedRoute>
        }
      />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="ankuendigungen" element={<Dashboard />} />
        <Route path="mitglieder" element={<MemberList />} />
        <Route path="zeitstempelung" element={<Zeitstempelung />} />
        <Route path="benutzer" element={<UserManagement />} />
        <Route path="administration" element={<Administration />} />
        <Route path="informationen" element={<Informationen />} />
        <Route path="logs" element={<Logs />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
