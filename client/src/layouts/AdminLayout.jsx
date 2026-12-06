import { useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BedDouble,
  CalendarCheck,
  CalendarDays,
  CircleDollarSign,
  FileClock,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Smartphone,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { HOTEL_INFO } from '../constants/hotelInfo.js';
import { ROUTES } from '../constants/routes.js';
import { useAuth } from '../context/AuthContext.jsx';
import { cn } from '../utils/cn.js';
import { useDialog } from '../hooks/useDialog.js';

const ADMIN_NAV_ITEMS = [
  { label: 'Overview', icon: LayoutDashboard, to: ROUTES.ADMIN_DASHBOARD, view: 'overview' },
  { label: 'Rooms & suites', icon: BedDouble, to: `${ROUTES.ADMIN_DASHBOARD}?view=rooms`, view: 'rooms' },
  { label: 'Editorial CMS', icon: FileText, to: ROUTES.ADMIN_CONTENT },
  { label: 'Bookings', icon: CalendarCheck, to: ROUTES.ADMIN_BOOKINGS },
  { label: 'Availability', icon: CalendarDays, to: ROUTES.ADMIN_AVAILABILITY },
  { label: 'Reports', icon: BarChart3, to: ROUTES.ADMIN_REPORTS },
  { label: 'Guests', icon: Users, to: ROUTES.ADMIN_GUESTS },
  { label: 'Audit logs', icon: FileClock, to: ROUTES.ADMIN_AUDIT_LOGS },
  { label: 'Operations', icon: Activity, to: ROUTES.ADMIN_OPERATIONS },
  { label: 'Test payments', icon: CircleDollarSign, to: `${ROUTES.ADMIN_DASHBOARD}?view=payments`, view: 'payments' },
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
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [error, setError] = useState('');
  const selectedView = searchParams.get('view') || 'overview';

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
            <span className="font-ui text-[10px] uppercase tracking-[0.2em] text-elara-gold">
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
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="space-y-1 p-4">
          {ADMIN_NAV_ITEMS.map(({ label, icon: Icon, to, view }) => (
            <NavLink
              key={label}
              to={to}
              end={to === ROUTES.ADMIN_DASHBOARD}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => {
                const active = view ? (isActive && selectedView === view) : isActive;
                return cn(
                  'flex w-full items-center gap-3 rounded-sm border-l-2 px-4 py-3 text-left font-ui text-xs uppercase tracking-[0.12em] transition-colors',
                  active
                    ? 'border-elara-gold bg-elara-forest text-elara-ivory'
                    : 'border-transparent text-elara-ivory/70 hover:bg-elara-ivory/10'
                );
              }}
            >
              <Icon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-elara-ivory/10 px-4 py-4">
          <p className="px-4 pb-2 font-ui text-[10px] uppercase tracking-[0.15em] text-elara-ivory/50">
            Delivery tests
          </p>
          <nav aria-label="OTP delivery tests" className="space-y-1">
            <NavLink
              to={ROUTES.TEST_OTP}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => cn(
                'flex w-full items-center gap-3 rounded-sm border-l-2 px-4 py-3 text-left font-ui text-xs uppercase tracking-[0.12em] transition-colors',
                isActive
                  ? 'border-elara-gold bg-elara-forest text-elara-ivory'
                  : 'border-transparent text-elara-ivory/70 hover:bg-elara-ivory/10'
              )}
            >
              <Smartphone className="h-4 w-4 text-elara-gold" aria-hidden="true" />
              <span>SMS OTP test</span>
            </NavLink>
            <NavLink
              to={ROUTES.TEST_EMAIL_OTP}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => cn(
                'flex w-full items-center gap-3 rounded-sm border-l-2 px-4 py-3 text-left font-ui text-xs uppercase tracking-[0.12em] transition-colors',
                isActive
                  ? 'border-elara-gold bg-elara-forest text-elara-ivory'
                  : 'border-transparent text-elara-ivory/70 hover:bg-elara-ivory/10'
              )}
            >
              <Mail className="h-4 w-4 text-elara-gold" aria-hidden="true" />
              <span>Email OTP test</span>
            </NavLink>
          </nav>
        </div>
      </div>

      <div className="space-y-2 border-t border-elara-ivory/15 p-4">
        <Link
          to={ROUTES.GUEST_ACCOUNT}
          className="flex items-center gap-3 rounded-sm px-4 py-2.5 font-ui text-xs uppercase tracking-[0.12em] text-elara-ivory/80 hover:bg-elara-ivory/10"
        >
          <UserRound className="h-4 w-4 text-elara-gold" aria-hidden="true" />
          <span>My account</span>
        </Link>
        <Link
          to={ROUTES.HOME}
          className="flex items-center gap-3 rounded-sm px-4 py-2.5 font-ui text-xs uppercase tracking-[0.12em] text-elara-ivory/80 hover:bg-elara-ivory/10"
        >
          <Globe className="h-4 w-4 text-elara-gold" aria-hidden="true" />
          <span>Public website</span>
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-sm px-4 py-2.5 text-left font-ui text-xs uppercase tracking-[0.12em] text-elara-ivory/80 hover:bg-elara-ivory/10"
        >
          <LogOut className="h-4 w-4 text-elara-gold" aria-hidden="true" />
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
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div>
              <p className="font-ui text-[10px] uppercase tracking-[0.15em] text-elara-gold">Hotel operations</p>
              <h1 className="font-display text-xl text-elara-dark">Management console</h1>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden max-w-48 truncate text-sm text-elara-muted sm:inline">
              {user?.email}
            </span>
            <Link to={ROUTES.HOME} className="font-ui text-xs uppercase tracking-[0.12em] text-elara-forest hover:underline">
              Exit console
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
