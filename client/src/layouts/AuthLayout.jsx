import { Link, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { HOTEL_INFO } from '../constants/hotelInfo.js';
import { MEDIA_ASSETS } from '../constants/media.js';
import { ROUTES } from '../constants/routes.js';
import AssetImage from '../components/common/AssetImage.jsx';

/**
 * Split layout for sign-in, registration, and account-recovery pages.
 */
export function AuthLayout({ children }) {
  const { pathname } = useLocation();
  const adminMode = pathname === ROUTES.ADMIN_LOGIN;

  return (
    <div className="grid min-h-screen lg:grid-cols-12 bg-elara-ivory">
      <aside className="relative hidden lg:col-span-5 lg:flex flex-col justify-between overflow-hidden bg-elara-dark p-12 text-elara-ivory">
        <AssetImage
          src={MEDIA_ASSETS.aboutArchitecture}
          alt="Hotel Elara sanctuary entrance"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="relative z-10">
          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center gap-2 font-ui text-sm font-medium text-elara-gold-light hover:text-elara-ivory transition-colors"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Return to Hotel Elara
          </Link>
        </div>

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

      <main className="flex flex-col justify-between px-4 py-6 sm:px-12 lg:col-span-7 lg:px-16 lg:py-12">
        <div className="flex items-center justify-between lg:hidden">
          <Link
            to={ROUTES.HOME}
            className="flex items-center"
            aria-label={`${HOTEL_INFO.name} Home`}
          >
            <img
              src={HOTEL_INFO.logo.wordmark}
              alt="Hotel Elara, Salt Lake City, Kolkata"
              width={128}
              height={38}
              className="h-auto w-32 object-contain brightness-[0.38] contrast-125"
            />
          </Link>
          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 font-ui text-sm font-medium text-elara-forest"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Home
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-10">
          {children ?? <Outlet />}
        </div>

        <p className="text-center font-ui text-xs text-elara-muted lg:text-left">
          Guest and administrator access use the configured Hotel Elara sign-in service.
        </p>
      </main>
    </div>
  );
}

export default AuthLayout;

