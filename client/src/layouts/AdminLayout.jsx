import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import {
  BedDouble,
  CalendarCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { HOTEL_INFO } from '../constants/hotelInfo.js';
import { ROUTES } from '../constants/routes.js';
import { cn } from '../utils/cn.js';

const ADMIN_NAV_ITEMS = [
  { label: 'Overview', icon: LayoutDashboard, active: true },
  { label: 'Rooms & Suites', icon: BedDouble, active: false },
  { label: 'Bookings', icon: CalendarCheck, active: false },
  { label: 'Guest Directory', icon: Users, active: false },
  { label: 'Property Settings', icon: Settings, active: false },
];

/**
 * Admin management dashboard layout foundation (Phase 2 ready).
 * Provides responsive sidebar drawer, top navigation bar, and structured content shell.
 * Contains no fake API calls or mock CRUD actions.
 */
function AdminLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-elara-dark text-elara-ivory">
      <div>
        <div className="flex h-20 items-center justify-between border-b border-elara-ivory/15 px-6">
          <Link to={ROUTES.HOME} className="flex flex-col">
            <span className="font-display text-lg tracking-[0.16em] uppercase">
              {HOTEL_INFO.name}
            </span>
            <span className="font-ui text-[10px] uppercase tracking-[0.2em] text-elara-gold">
              Admin Shell
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close admin sidebar"
            className="rounded-sm p-1.5 text-elara-ivory/80 hover:bg-elara-ivory/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="p-4 space-y-1">
          {ADMIN_NAV_ITEMS.map(({ label, icon: Icon, active }) => (
            <button
              key={label}
              type="button"
              disabled={!active}
              title="Connected in Phase 2"
              className={cn(
                'flex w-full items-center gap-3 rounded-sm px-4 py-3 text-left font-ui text-xs uppercase tracking-[0.14em] transition-colors',
                active
                  ? 'bg-elara-forest text-elara-ivory border-l-2 border-elara-gold'
                  : 'text-elara-ivory/55 cursor-not-allowed'
              )}
            >
              <Icon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="border-t border-elara-ivory/15 p-4">
        <Link
          to={ROUTES.HOME}
          className="flex items-center gap-3 rounded-sm px-4 py-2.5 font-ui text-xs uppercase tracking-[0.14em] text-elara-ivory/80 hover:bg-elara-ivory/10"
        >
          <LogOut className="h-4 w-4 text-elara-gold" aria-hidden="true" />
          <span>Public Website</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-elara-ivory text-elara-charcoal">
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile slide-over sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-elara-dark/60"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b elara-hairline bg-white px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin sidebar"
              className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-elara-forest/20 text-elara-dark lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="font-ui text-[10px] uppercase tracking-[0.18em] text-elara-gold">
                Phase 2 Foundation
              </p>
              <h1 className="font-display text-xl text-elara-dark">
                Management Console
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden sm:inline-block rounded-sm border border-elara-forest/15 bg-elara-ivory px-3 py-1.5 font-ui text-xs text-elara-muted">
              Awaiting Cognito & DynamoDB
            </span>
            <Link
              to={ROUTES.HOME}
              className="font-ui text-xs uppercase tracking-[0.14em] text-elara-forest hover:underline"
            >
              Exit Console
            </Link>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 lg:p-10">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
}

export default AdminLayout;
