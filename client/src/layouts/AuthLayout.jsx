import { Outlet, useLocation } from 'react-router-dom';
import { HOTEL_INFO } from '../constants/hotelInfo.js';
import { MEDIA_ASSETS } from '../constants/media.js';
import { ROUTES } from '../constants/routes.js';
import AssetImage from '../components/common/AssetImage.jsx';
import Navbar from '../components/navigation/Navbar.jsx';

/**
 * Split layout for sign-in, registration, and account-recovery pages.
 */
export function AuthLayout({ children }) {
  const { pathname } = useLocation();
  const adminMode = pathname === ROUTES.ADMIN_LOGIN;

  return (
    <>
      <Navbar />
      <div className="grid min-h-screen bg-elara-ivory pt-16 sm:pt-20 lg:grid-cols-12">
        <aside className="relative hidden lg:col-span-5 lg:flex flex-col justify-between overflow-hidden bg-elara-dark p-12 text-elara-ivory">
          <AssetImage
            src={MEDIA_ASSETS.aboutArchitecture}
            alt="Hotel Elara sanctuary entrance"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-elara-gold/15 blur-3xl"
          />
          <div className="relative z-10 space-y-4">
            <p className="font-ui text-sm font-medium text-elara-gold">
              {adminMode ? 'Hotel operations access' : 'Guest account access'}
            </p>
            <h1>
              <img
                src={HOTEL_INFO.logo.wordmark}
                alt="Hotel Elara, Salt Lake City, Kolkata"
                width={224}
                height={67}
                className="h-auto w-56 object-contain"
              />
            </h1>
            <p className="font-editorial italic text-xl text-elara-ivory/85">
              {HOTEL_INFO.tagline}
            </p>
            <p className="max-w-sm text-sm leading-relaxed text-elara-ivory/75">
              {adminMode
                ? 'Access Hotel Elara operations and manage guest services from one secure workspace.'
                : 'Manage upcoming stays, personalized room preferences, and curated dining reservations in one tranquil space.'}
            </p>
          </div>

          <p className="relative z-10 font-ui text-xs text-elara-ivory/60">
            {HOTEL_INFO.address.full}
          </p>
        </aside>

        <main className="flex flex-col justify-between px-4 py-8 sm:px-12 lg:col-span-7 lg:px-16 lg:py-12">
          <div className="mx-auto w-full max-w-md pt-2 pb-6 sm:pt-4 sm:pb-8 lg:pt-6">
            <div className="rounded-2xl border elara-hairline bg-white p-6 shadow-card sm:p-8">
              {children ?? <Outlet />}
            </div>
          </div>

          <p className="text-center font-ui text-xs text-elara-muted lg:text-left">
            Guest and administrator access use the configured Hotel Elara sign-in service.
          </p>
        </main>
      </div>
    </>
  );
}

export default AuthLayout;

