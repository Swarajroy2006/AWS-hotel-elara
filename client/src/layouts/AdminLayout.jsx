import { useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BedIcon,
  CalendarCheckIcon,
  CalendarDotsIcon,
  ChartBarIcon,
  ClockCounterClockwiseIcon,
  CurrencyCircleDollarIcon,
  DeviceMobileIcon,
  EnvelopeIcon,
  FileTextIcon,
  GlobeIcon,
  ListIcon,
  PulseIcon,
  SignOutIcon,
  SquaresFourIcon,
  UserIcon,
  UsersIcon,
  XIcon,
  ArrowUpRightIcon,
} from '@phosphor-icons/react';
import { HOTEL_INFO } from '../constants/hotelInfo.js';
import { ROUTES } from '../constants/routes.js';
import { useAuth } from '../context/AuthContext.jsx';
import { cn } from '../utils/cn.js';
import { useDialog } from '../hooks/useDialog.js';

const ADMIN_NAV_ITEMS = [
  { label: 'Overview', icon: SquaresFourIcon, to: ROUTES.ADMIN_DASHBOARD },
  { label: 'Rooms & suites', icon: BedIcon, to: ROUTES.ADMIN_ROOMS },
  { label: 'Editorial CMS', icon: FileTextIcon, to: ROUTES.ADMIN_CONTENT },
  { label: 'Bookings', icon: CalendarCheckIcon, to: ROUTES.ADMIN_BOOKINGS },
  { label: 'Availability', icon: CalendarDotsIcon, to: ROUTES.ADMIN_AVAILABILITY },
  { label: 'Reports', icon: ChartBarIcon, to: ROUTES.ADMIN_REPORTS },
  { label: 'Guests', icon: UsersIcon, to: ROUTES.ADMIN_GUESTS },
  { label: 'Audit logs', icon: ClockCounterClockwiseIcon, to: ROUTES.ADMIN_AUDIT_LOGS },
  { label: 'Operations', icon: PulseIcon, to: ROUTES.ADMIN_OPERATIONS },
  { label: 'Test payments', icon: CurrencyCircleDollarIcon, to: ROUTES.ADMIN_PAYMENTS },
];

function AdminLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const mobileDrawerRef = useDialog({
    open: sidebarOpen,
    onClose: () => setSidebarOpen(false),
    initialFocusRef: closeButtonRef,
    restoreFocusRef: menuButtonRef,
  });
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [error, setError] = useState('');

  const handleSignOut = async () => {
    setError('');
    try {
      await signOut();
      navigate(ROUTES.HOME, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'You could not be signed out. Try again.');
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-elara-dark text-elara-ivory">
      <div>
        <div className="flex h-20 items-center justify-between border-b border-elara-ivory/15 px-6">
          <Link to={ROUTES.HOME} className="flex flex-col">
            <img
              src={HOTEL_INFO.logo.wordmark}
              alt={`${HOTEL_INFO.name}, Salt Lake City, Kolkata`}
              width={144}
              height={43}
              className="h-auto w-36 object-contain"
            />
              <span className="font-ui text-xs font-medium text-elara-gold">
              Operations
            </span>
          </Link>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close admin sidebar"
            className="inline-flex h-11 w-11 items-center justify-center rounded-sm p-1.5 text-elara-ivory/80 hover:bg-elara-ivory/10 lg:hidden"
          >
            <XIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="space-y-1 p-4">
          {ADMIN_NAV_ITEMS.map(({ label, icon: Icon, to }) => (
            <NavLink
              key={label}
              to={to}
              end={to === ROUTES.ADMIN_DASHBOARD}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => cn(
                'flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left font-ui text-sm font-medium transition-colors',
                isActive
                  ? 'bg-elara-forest text-elara-ivory shadow-sm'
                  : 'text-elara-ivory/75 hover:bg-elara-ivory/10 hover:text-elara-ivory'
              )}
            >
              <Icon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-elara-ivory/10 px-4 py-4">
          <p className="px-3.5 pb-2 font-ui text-xs font-medium text-elara-ivory/50">
            Delivery tests
          </p>
          <nav aria-label="OTP delivery tests" className="space-y-1">
            <NavLink
              to={ROUTES.TEST_OTP}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => cn(
                'flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left font-ui text-sm font-medium transition-colors',
                isActive
                  ? 'bg-elara-forest text-elara-ivory shadow-sm'
                  : 'text-elara-ivory/75 hover:bg-elara-ivory/10 hover:text-elara-ivory'
              )}
            >
              <DeviceMobileIcon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
              <span>SMS OTP test</span>
            </NavLink>
            <NavLink
              to={ROUTES.TEST_EMAIL_OTP}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => cn(
                'flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left font-ui text-sm font-medium transition-colors',
                isActive
                  ? 'bg-elara-forest text-elara-ivory shadow-sm'
                  : 'text-elara-ivory/75 hover:bg-elara-ivory/10 hover:text-elara-ivory'
              )}
            >
              <EnvelopeIcon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
              <span>Email OTP test</span>
            </NavLink>
          </nav>
        </div>
      </div>

      <div className="space-y-1 border-t border-elara-ivory/15 p-4">
        <Link
          to={ROUTES.GUEST_ACCOUNT}
          className="flex items-center gap-3 rounded-lg px-3.5 py-2.5 font-ui text-sm font-medium text-elara-ivory/80 transition-colors hover:bg-elara-ivory/10"
        >
          <UserIcon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
          <span>My account</span>
        </Link>
        <Link
          to={ROUTES.HOME}
          className="flex items-center gap-3 rounded-lg px-3.5 py-2.5 font-ui text-sm font-medium text-elara-ivory/80 transition-colors hover:bg-elara-ivory/10"
        >
          <GlobeIcon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
          <span>Public website</span>
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left font-ui text-sm font-medium text-elara-ivory/80 transition-colors hover:bg-elara-ivory/10"
        >
          <SignOutIcon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-elara-ivory text-elara-charcoal">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          {sidebarContent}
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex overscroll-contain lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            tabIndex={-1}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-elara-dark/60"
          />
          <aside
            ref={mobileDrawerRef}
            id="admin-mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation drawer"
            tabIndex={-1}
            className="relative z-10 w-64 max-w-[80vw] overflow-y-auto overscroll-contain focus:outline-none"
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b elara-hairline bg-white px-3 py-3 sm:min-h-20 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-expanded={sidebarOpen}
              aria-controls="admin-mobile-sidebar"
              aria-label="Open admin sidebar"
              className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-elara-forest/20 text-elara-dark lg:hidden"
            >
              <ListIcon className="h-5 w-5" aria-hidden="true" />
            </button>
            <div>
              <p className="font-ui text-xs font-medium text-elara-gold">Hotel operations</p>
              <h1 className="font-display text-base leading-tight text-elara-dark sm:text-xl">
                Management console
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden max-w-48 truncate rounded-full bg-elara-ivory px-3 py-1 text-xs text-elara-muted sm:inline">
              {user?.email}
            </span>
            <Link
              to={ROUTES.HOME}
              aria-label="Exit console"
              className="inline-flex items-center gap-1.5 rounded-lg border elara-hairline bg-white px-2 py-1.5 font-ui text-xs font-medium text-elara-forest transition-colors hover:border-elara-forest/30 hover:bg-elara-ivory sm:px-3"
            >
              <span className="hidden sm:inline">Exit console</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-3 sm:p-8 lg:p-10">
          {error && (
            <p role="alert" className="mb-6 rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              {error}
            </p>
          )}
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;
