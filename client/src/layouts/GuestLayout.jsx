import { useState } from 'react';
import { Link, Outlet, useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, Home, LogOut, User } from 'lucide-react';
import { HOTEL_INFO } from '../constants/hotelInfo.js';
import { ROUTES } from '../constants/routes.js';
import { useAuth } from '../context/AuthContext.jsx';

export function GuestLayout({ children }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [error, setError] = useState('');
  const activeView = searchParams.get('view') === 'bookings' ? 'bookings' : 'profile';

  const handleSignOut = async () => {
    setError('');
    try {
      await signOut();
      navigate(ROUTES.HOME, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'You could not be signed out. Try again.');
    }
  };

  return (
    <div className="min-h-screen bg-elara-ivory text-elara-charcoal">
      <header className="border-b elara-hairline bg-white">
        <div className="elara-container flex min-h-20 flex-wrap items-center justify-between gap-4 py-4">
          <Link
            to={ROUTES.HOME}
            className="flex items-center"
            aria-label={`${HOTEL_INFO.name} Home`}
          >
            <img
              src={HOTEL_INFO.logo.wordmark}
              alt="Hotel Elara, Salt Lake City, Kolkata"
              width={144}
              height={43}
              className="h-auto w-36 object-contain"
            />
          </Link>

          <nav aria-label="Guest account navigation" className="grid w-full grid-cols-2 gap-x-3 gap-y-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-7">
            <Link
              to={ROUTES.GUEST_ACCOUNT}
              aria-current={activeView === 'profile' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 border-b pb-1 font-ui text-xs uppercase tracking-[0.12em] ${
                activeView === 'profile' ? 'border-elara-gold text-elara-forest' : 'border-transparent text-elara-muted'
              }`}
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Profile
            </Link>
            <Link
              to={`${ROUTES.GUEST_ACCOUNT}?view=bookings`}
              aria-current={activeView === 'bookings' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 border-b pb-1 font-ui text-xs uppercase tracking-[0.12em] ${
                activeView === 'bookings' ? 'border-elara-gold text-elara-forest' : 'border-transparent text-elara-muted'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Bookings
            </Link>
            <Link
              to={ROUTES.HOME}
              className="inline-flex items-center gap-1.5 font-ui text-xs uppercase tracking-[0.12em] text-elara-charcoal hover:text-elara-forest"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Hotel site
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 font-ui text-xs uppercase tracking-[0.12em] text-elara-charcoal hover:text-elara-forest"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </button>
          </nav>
        </div>
      </header>

      <main className="elara-container py-10 sm:py-14">
        {error && (
          <p role="alert" className="mb-6 rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {error}
          </p>
        )}
        {children ?? <Outlet />}
      </main>
    </div>
  );
}

export default GuestLayout;
