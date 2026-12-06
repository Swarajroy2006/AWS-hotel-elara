import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, User, X } from 'lucide-react';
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
    document.body.style.overflow = mobileMenuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  const overHero = isHome && !isScrolled && !mobileMenuOpen;

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 transition-colors duration-300',
        overHero
          ? 'bg-gradient-to-b from-elara-dark/75 via-elara-dark/40 to-transparent text-elara-ivory'
          : 'border-b elara-hairline bg-elara-ivory/95 text-elara-dark backdrop-blur-md'
      )}
    >
      <div className="elara-container flex h-16 items-center justify-between gap-2 sm:h-20 sm:gap-6">
        <Link
          to={ROUTES.HOME}
          className="flex min-w-0 flex-col leading-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
          aria-label={`${HOTEL_INFO.name} Home`}
        >
          <span className="truncate font-display text-base tracking-[0.12em] uppercase sm:text-2xl sm:tracking-[0.18em]">
            {HOTEL_INFO.name}
          </span>
          <span
            className={cn(
              'mt-1 font-ui text-[10px] tracking-[0.26em] uppercase',
              overHero ? 'text-elara-gold-light' : 'text-elara-muted'
            )}
          >
            Academic Project
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-8">
          {PUBLIC_NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === ROUTES.HOME}
              className={({ isActive }) =>
                cn(
                  'relative py-1 font-ui text-xs font-medium uppercase tracking-[0.16em] transition-colors',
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

        <div className="hidden lg:flex items-center gap-4">
          <Link
            to={user ? ROUTES.GUEST_ACCOUNT : ROUTES.LOGIN}
            className={cn(
              'inline-flex items-center gap-1.5 font-ui text-xs font-medium uppercase tracking-[0.14em] transition-colors',
              overHero
                ? 'text-elara-ivory/90 hover:text-elara-gold-light'
                : 'text-elara-charcoal hover:text-elara-forest'
            )}
          >
            {user?.profilePhotoUrl ? (
              <img src={user.profilePhotoUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
            ) : user ? (
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-elara-forest text-[10px] font-semibold text-elara-ivory">{initials(user)}</span>
            ) : <User className="h-3.5 w-3.5" aria-hidden="true" />}
            {user ? 'Account' : 'Sign In'}
          </Link>
          <Link
            to={ROUTES.ADMIN_LOGIN}
            className={cn(
              'font-ui text-[10px] font-medium uppercase tracking-[0.12em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-elara-gold',
              overHero
                ? 'text-elara-ivory/75 hover:text-elara-gold-light'
                : 'text-elara-muted hover:text-elara-forest'
            )}
          >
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
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation-drawer"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className={cn(
            'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border lg:hidden transition-colors',
            overHero
              ? 'border-elara-ivory/35 text-elara-ivory hover:bg-elara-ivory/10'
              : 'border-elara-forest/20 text-elara-dark hover:bg-elara-cream'
          )}
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div
          id="mobile-navigation-drawer"
          className="fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto bg-elara-ivory px-4 py-6 text-elara-dark sm:px-6 lg:hidden border-t elara-hairline"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col divide-y divide-elara-forest/10">
            {PUBLIC_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === ROUTES.HOME}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between py-4 font-display text-2xl transition-colors',
                    isActive ? 'text-elara-forest' : 'text-elara-charcoal hover:text-elara-forest'
                  )
                }
              >
                <span>{item.label}</span>
                <span className="font-ui text-[11px] uppercase tracking-[0.2em] text-elara-gold">
                  View
                </span>
              </NavLink>
            ))}
          </nav>

          <div className="mt-8 flex flex-col gap-3 border-t elara-hairline pt-8">
            <Button to={ROUTES.ROOMS} variant="primary" size="lg" className="w-full">
              Explore Rooms & Suites
            </Button>
            <Button to={ROUTES.LOGIN} variant="outline" size="lg" className="w-full">
              Guest Sign In
            </Button>
            <Button to={ROUTES.ADMIN_LOGIN} variant="ghost" size="lg" className="w-full">
              Admin Login
            </Button>
          </div>

          <div className="mt-8 space-y-1 text-sm text-elara-muted">
            <p className="font-ui text-xs uppercase tracking-[0.16em] text-elara-gold">
              Concierge Desk
            </p>
            <p>{HOTEL_INFO.address.full}</p>
            <p>{HOTEL_INFO.contact.phone}</p>
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;

