import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ROUTES } from '../constants/routes.js';
import LoadingScreen from '../components/common/LoadingScreen.jsx';

export function ProtectedRoute({ admin = false }) {
  const { user, loading, isAdmin, authError } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <LoadingScreen
        title="Verifying your account…"
        subtitle="Checking your Hotel Elara session"
        fullScreen
      />
    );
  }
  if (!user) {
    const loginPath = admin
      ? ROUTES.ADMIN_LOGIN
      : `${ROUTES.LOGIN}?next=${encodeURIComponent(location.pathname + location.search)}`;
    return (
      <Navigate
        to={loginPath}
        replace
        state={{ authError }}
      />
    );
  }
  if (admin && !isAdmin) return <Navigate to={ROUTES.GUEST_ACCOUNT} replace />;
  return <Outlet />;
}
