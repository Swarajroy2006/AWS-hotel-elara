import { Link, Outlet } from 'react-router-dom';
import { Calendar, Home, User } from 'lucide-react';
import { HOTEL_INFO } from '../constants/hotelInfo.js';
import { ROUTES } from '../constants/routes.js';

/**
 * Guest portal layout foundation (Phase 3 ready).
 * Provides account navigation bar, profile shell, and booking shell area.
 */
export function GuestLayout({ children }) {
  return (
    <div className="min-h-screen bg-elara-ivory text-elara-charcoal">
      <header className="border-b elara-hairline bg-white">
        <div className="elara-container flex h-20 items-center justify-between gap-4">
          <Link
            to={ROUTES.HOME}
            className="font-display text-xl tracking-[0.16em] uppercase text-elara-dark"
          >
            {HOTEL_INFO.name}
          </Link>

          <nav aria-label="Guest account navigation" className="flex items-center gap-5 sm:gap-7">
            <span className="inline-flex items-center gap-1.5 font-ui text-xs uppercase tracking-[0.14em] text-elara-forest border-b border-elara-gold pb-1">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Profile
            </span>
            <span className="inline-flex items-center gap-1.5 font-ui text-xs uppercase tracking-[0.14em] text-elara-muted">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Bookings
            </span>
            <Link
              to={ROUTES.HOME}
              className="inline-flex items-center gap-1.5 font-ui text-xs uppercase tracking-[0.14em] text-elara-charcoal hover:text-elara-forest"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Hotel Site
            </Link>
          </nav>
        </div>
      </header>

      <main className="elara-container py-10 sm:py-14">{children ?? <Outlet />}</main>
    </div>
  );
}

export default GuestLayout;

