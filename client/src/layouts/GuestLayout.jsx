import { useRef, useState } from 'react';
import { Link, Outlet, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarBlankIcon,
  HouseIcon,
  ListIcon,
  SignOutIcon,
  UserIcon,
  XIcon,
} from '@phosphor-icons/react';
import { HOTEL_INFO } from '../constants/hotelInfo.js';
import { ROUTES } from '../constants/routes.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useDialog } from '../hooks/useDialog.js';
import { cn } from '../utils/cn.js';

const GUEST_NAV_ITEMS = [
  { label: 'Profile', to: ROUTES.GUEST_ACCOUNT, icon: UserIcon, view: 'profile' },
  {
    label: 'Bookings',
    to: `${ROUTES.GUEST_ACCOUNT}?view=bookings`,
    icon: CalendarBlankIcon,
    view: 'bookings',
  },
  { label: 'Hotel site', to: ROUTES.HOME, icon: HouseIcon },
];

function GuestNavigationLinks({ activeView, mobile = false, onNavigate }) {
  return GUEST_NAV_ITEMS.map(({ label, to, icon: Icon, view }) => {
    const isActive = view === activeView;

    return (
      <Link
        key={label}
        to={to}
        onClick={onNavigate}
        aria-current={isActive ? 'page' : undefined}
        className={cn(
          'inline-flex items-center gap-2 font-ui text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold',
          mobile
            ? 'min-h-12 w-full rounded-r-sm border-l-2 px-4 py-3'
            : 'rounded-lg px-3 py-1.5',
          isActive
            ? mobile
              ? 'border-elara-gold bg-elara-forest/5 text-elara-forest'
              : 'bg-elara-forest/8 text-elara-forest'
            : mobile
              ? 'border-transparent text-elara-charcoal hover:bg-elara-cream/60 hover:text-elara-forest'
              : 'text-elara-muted hover:text-elara-dark'
        )}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </Link>
    );
  });
}

export function GuestLayout({ children }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [error, setError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const mobileDrawerRef = useDialog({
    open: mobileMenuOpen,
    onClose: () => setMobileMenuOpen(false),
    initialFocusRef: closeButtonRef,
    restoreFocusRef: menuButtonRef,
  });
  const activeView = searchParams.get('view') === 'bookings' ? 'bookings' : 'profile';

  const handleSignOut = async () => {
    setError('');
    setMobileMenuOpen(false);
    try {
      await signOut();
      navigate(ROUTES.HOME, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'You could not be signed out. Try again.');
    }
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <div className="min-h-screen bg-elara-ivory text-elara-charcoal print:min-h-0 print:bg-white">
      <header className="border-b elara-hairline bg-white print:hidden">
        <div className="elara-container flex min-h-20 items-center justify-between gap-4 py-4">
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
              className="h-auto w-36 object-contain brightness-[0.38] contrast-125"
            />
          </Link>

          <div className="flex items-center gap-2">
            <nav
              aria-label="Guest account navigation"
              className="hidden items-center gap-2 md:flex"
            >
              <GuestNavigationLinks activeView={activeView} />
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 font-ui text-sm font-medium text-elara-charcoal transition-colors hover:text-elara-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
              >
                <SignOutIcon className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </nav>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-expanded={mobileMenuOpen}
              aria-controls="guest-mobile-navigation"
              aria-label={mobileMenuOpen ? 'Close guest navigation menu' : 'Open guest navigation menu'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-elara-forest/20 text-elara-dark transition-colors hover:bg-elara-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold md:hidden"
            >
              {mobileMenuOpen
                ? <XIcon className="h-5 w-5" aria-hidden="true" />
                : <ListIcon className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      <button
        type="button"
        aria-label="Close guest navigation menu"
        tabIndex={mobileMenuOpen ? 0 : -1}
        disabled={!mobileMenuOpen}
        onClick={closeMobileMenu}
        className={cn(
          'fixed inset-0 z-40 bg-elara-dark/45 backdrop-blur-[2px] transition-opacity duration-300 motion-reduce:transition-none md:hidden',
          mobileMenuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      <aside
        ref={mobileDrawerRef}
        id="guest-mobile-navigation"
        role="dialog"
        aria-modal={mobileMenuOpen}
        aria-label="Guest account navigation menu"
        aria-hidden={!mobileMenuOpen}
        inert={mobileMenuOpen ? undefined : ''}
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-[min(88vw,24rem)] flex-col overscroll-contain bg-elara-ivory text-elara-dark shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none md:hidden',
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
        )}
      >
        <div className="flex items-center justify-between border-b elara-hairline px-5 py-5">
          <Link
            to={ROUTES.HOME}
            onClick={closeMobileMenu}
            className="flex items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
            aria-label={`${HOTEL_INFO.name} Home`}
          >
            <img
              src={HOTEL_INFO.logo.wordmark}
              alt={`${HOTEL_INFO.name}, Salt Lake City, Kolkata`}
              width={144}
              height={43}
              className="h-auto w-36 object-contain brightness-[0.38] contrast-125"
            />
          </Link>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeMobileMenu}
            aria-label="Close guest navigation menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-elara-cream/70 text-elara-dark transition-colors hover:bg-elara-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
          >
            <XIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Mobile guest account navigation"
          className="flex-1 overflow-y-auto px-4 py-4"
        >
          <div className="flex flex-col gap-1">
            <GuestNavigationLinks
              activeView={activeView}
              mobile
              onNavigate={closeMobileMenu}
            />
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-4 inline-flex min-h-12 w-full items-center gap-2 border-t elara-hairline px-4 pt-4 font-ui text-sm font-medium text-elara-charcoal transition-colors hover:text-elara-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
          >
            <SignOutIcon className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>
        </nav>
      </aside>

      <main className="elara-container py-10 sm:py-14 print:max-w-none print:p-0">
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
