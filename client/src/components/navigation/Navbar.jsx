import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { CaretRightIcon, ListIcon, ShieldCheckIcon, UserIcon, XIcon } from '@phosphor-icons/react';
import { PUBLIC_NAV_LINKS, ROUTES } from '../../constants/routes.js';
import { HOTEL_INFO } from '../../constants/hotelInfo.js';
import { cn } from '../../utils/cn.js';
import Button from '../common/Button.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

function initials(user) {
  return `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'G';
}

/**
 * Primary public navigation bar with transparent hero overlay on Home
 * and responsive mobile drawer navigation.
 */
export function Navbar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const isHome = pathname === ROUTES.HOME;
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const drawerRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 36);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = drawerRef.current?.querySelectorAll('a[href], button:not(:disabled)');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    menuButtonRef.current?.focus();
  };

  const overHero = isHome && !isScrolled && !mobileMenuOpen;

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 transition-colors duration-300',
        overHero
          ? 'bg-gradient-to-b from-elara-dark/75 via-elara-dark/40 to-transparent text-elara-ivory'
          : cn(
              'border-b elara-hairline bg-elara-ivory/95 text-elara-dark',
              !mobileMenuOpen && 'backdrop-blur-md'
            )
      )}
    >
      <div className="elara-container flex h-16 items-center justify-between gap-2 sm:h-20 sm:gap-6">
        <Link
          to={ROUTES.HOME}
          className="flex min-w-0 items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
          aria-label={`${HOTEL_INFO.name} Home`}
        >
          <img
            src={HOTEL_INFO.logo.wordmark}
            alt="Hotel Elara, Salt Lake City, Kolkata"
            width={160}
            height={48}
            className={cn(
              'h-auto w-32 object-contain transition-[filter] duration-300 sm:w-40',
              !overHero && 'brightness-[0.38] contrast-125'
            )}
          />
        </Link>

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-8">
          {PUBLIC_NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === ROUTES.HOME}
              className={({ isActive }) =>
                cn(
                  'relative py-1 font-ui text-sm font-medium transition-colors',
                  overHero
                    ? isActive
                      ? 'text-elara-gold-light'
                      : 'text-elara-ivory/90 hover:text-elara-gold-light'
                    : isActive
                      ? 'text-elara-forest'
                      : 'text-elara-charcoal/80 hover:text-elara-forest'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-0.5 h-px bg-elara-gold"
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-6">
          <Link
            to={user ? ROUTES.GUEST_ACCOUNT : ROUTES.LOGIN}
            className={cn(
              'inline-flex items-center gap-2 font-ui text-sm font-medium transition-colors',
              overHero
                ? 'text-elara-ivory/90 hover:text-elara-gold-light'
                : 'text-elara-charcoal hover:text-elara-forest'
            )}
          >
            {user?.profilePhotoUrl ? (
              <img src={user.profilePhotoUrl} alt="" width={28} height={28} className="h-7 w-7 rounded-full object-cover" />
            ) : user ? (
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-elara-forest text-[10px] font-semibold text-elara-ivory">{initials(user)}</span>
            ) : <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />}
            {user ? 'Account' : 'Sign In'}
          </Link>
          <Link
            to={ROUTES.ADMIN_LOGIN}
            className={cn(
              'inline-flex items-center gap-1.5 font-ui text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-elara-gold',
              overHero
                ? 'text-elara-ivory/75 hover:text-elara-gold-light'
                : 'text-elara-muted hover:text-elara-forest'
            )}
          >
            <ShieldCheckIcon className="h-4 w-4" aria-hidden="true" />
            Admin Login
          </Link>
          <Button
            to={ROUTES.ROOMS}
            variant={overHero ? 'gold' : 'primary'}
            size="sm"
          >
            Book Your Stay
          </Button>
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => (mobileMenuOpen ? closeMobileMenu() : setMobileMenuOpen(true))}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation-drawer"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className={cn(
            'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border lg:hidden transition-colors',
            overHero
              ? 'border-elara-ivory/35 text-elara-ivory hover:bg-elara-ivory/10'
              : 'border-elara-forest/20 text-elara-dark hover:bg-elara-cream'
          )}
        >
          {mobileMenuOpen ? <XIcon className="h-5 w-5" aria-hidden="true" /> : <ListIcon className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      <button
        type="button"
        aria-label="Close navigation menu"
        tabIndex={mobileMenuOpen ? 0 : -1}
        disabled={!mobileMenuOpen}
        onClick={closeMobileMenu}
        className={cn(
          'fixed inset-0 z-40 bg-elara-dark/45 backdrop-blur-[2px] transition-opacity duration-300 motion-reduce:transition-none lg:hidden',
          mobileMenuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />

      <aside
        ref={drawerRef}
        id="mobile-navigation-drawer"
        role="dialog"
        aria-modal={mobileMenuOpen}
        aria-label="Mobile navigation"
        aria-hidden={!mobileMenuOpen}
        inert={mobileMenuOpen ? undefined : ''}
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-[min(88vw,24rem)] flex-col overscroll-contain bg-elara-ivory text-elara-dark shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none lg:hidden',
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
        )}
      >
        <div className="flex items-center justify-between border-b elara-hairline px-5 py-5 sm:px-7">
          <Link
            to={ROUTES.HOME}
            onClick={closeMobileMenu}
            className="flex items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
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
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeMobileMenu}
            aria-label="Close navigation menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-elara-cream/70 text-elara-dark transition-colors hover:bg-elara-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
          >
            <XIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid gap-3 border-b elara-hairline px-5 py-5 sm:px-7">
          <Button
            to={ROUTES.ROOMS}
            variant="primary"
            size="lg"
            className="w-full"
            onClick={closeMobileMenu}
          >
            Book Your Stay
          </Button>
          <Button
            to={ROUTES.LOGIN}
            variant="outline"
            size="lg"
            className="w-full"
            onClick={closeMobileMenu}
          >
            Guest Sign In
          </Button>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="flex-1 overflow-y-auto px-4 py-4 sm:px-6"
        >
          <div className="flex flex-col gap-1">
            {PUBLIC_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === ROUTES.HOME}
                onClick={closeMobileMenu}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-12 items-center justify-between rounded-r-sm border-l-2 px-4 py-3 font-ui text-base transition-colors',
                    isActive
                      ? 'border-elara-gold bg-elara-forest/5 font-medium text-elara-forest'
                      : 'border-transparent text-elara-charcoal hover:bg-elara-cream/60 hover:text-elara-forest'
                  )
                }
              >
                {item.label}
                <CaretRightIcon className="h-4 w-4 text-elara-muted" aria-hidden="true" />
              </NavLink>
            ))}
          </div>

          <Link
            to={ROUTES.ADMIN_LOGIN}
            onClick={closeMobileMenu}
            className="mt-6 inline-flex min-h-11 items-center gap-2 px-4 font-ui text-sm font-medium text-elara-muted transition-colors hover:text-elara-forest"
          >
            <ShieldCheckIcon className="h-4 w-4" aria-hidden="true" />
            Admin Login
          </Link>
        </nav>

        <div className="border-t elara-hairline bg-white/70 px-5 py-5 text-sm text-elara-muted sm:px-7">
          <p className="mb-1 font-ui text-xs font-medium text-elara-gold">
            Concierge
          </p>
          <p>{HOTEL_INFO.address.full}</p>
          <a
            href={`tel:${HOTEL_INFO.contact.phone.replace(/[^\d+]/g, '')}`}
            className="mt-3 inline-flex min-h-11 items-center font-medium text-elara-forest hover:text-elara-dark"
          >
            {HOTEL_INFO.contact.phone}
          </a>
        </div>
      </aside>
    </header>
  );
}

export default Navbar;

