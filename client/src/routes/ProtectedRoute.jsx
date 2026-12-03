import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ROUTES } from '../constants/routes.js';

export function ProtectedRoute({ admin = false }) {
  const { user, loading, isAdmin, authError } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="elara-container py-24 text-center" role="status">
        Verifying your account…
      </div>
    );
  }
  if (!user) {
    const loginPath = admin
      ? `${ROUTES.LOGIN}?mode=admin`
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
