import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { HOTEL_INFO } from '../../constants/hotelInfo.js';
import { PUBLIC_NAV_LINKS, ROUTES } from '../../constants/routes.js';

/**
 * Editorial multi-column footer on Deep Dark Green (#102B24).
 */
export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-elara-dark text-elara-ivory">
      <div className="elara-container py-16 sm:py-20">
        <div className="grid gap-12 border-b border-elara-ivory/15 pb-12 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-4">
            <div>
              <p className="font-display text-2xl tracking-[0.16em] uppercase text-elara-ivory">
                {HOTEL_INFO.name}
              </p>
              <p className="mt-1 font-editorial italic text-lg text-elara-gold-light">
                {HOTEL_INFO.tagline}
              </p>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-elara-ivory/75">
              A quiet coastal sanctuary crafted from limestone, smoked oak, and living cypress—designed for travelers who value unhurried comfort and thoughtful hospitality.
            </p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-ui text-xs font-medium uppercase tracking-[0.18em] text-elara-gold mb-4">
              Explore
            </h3>
            <ul className="space-y-2.5 text-sm text-elara-ivory/80">
              {PUBLIC_NAV_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="transition-colors hover:text-elara-gold-light"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-ui text-xs font-medium uppercase tracking-[0.18em] text-elara-gold mb-4">
              Guest & Portal
            </h3>
            <ul className="space-y-2.5 text-sm text-elara-ivory/80">
              <li>
                <Link to={ROUTES.LOGIN} className="transition-colors hover:text-elara-gold-light">
                  Guest Sign In
                </Link>
              </li>
              <li>
                <Link to={ROUTES.REGISTER} className="transition-colors hover:text-elara-gold-light">
                  Create Account
                </Link>
              </li>
              <li>
                <Link
                  to={ROUTES.GUEST_ACCOUNT}
                  className="transition-colors hover:text-elara-gold-light"
                >
                  Guest Portal Shell
                </Link>
              </li>
              <li>
                <Link
                  to={ROUTES.ADMIN_DASHBOARD}
                  className="transition-colors hover:text-elara-gold-light"
                >
                  Staff Admin Shell
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-3 text-sm text-elara-ivory/80">
            <h3 className="font-ui text-xs font-medium uppercase tracking-[0.18em] text-elara-gold mb-4">
              Contact & Arrival
            </h3>
            <p className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
              <span>{HOTEL_INFO.address.full}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
              <span>{HOTEL_INFO.contact.phone}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
              <span>{HOTEL_INFO.contact.conciergeEmail}</span>
            </p>
            <p className="pt-2 font-ui text-xs text-elara-ivory/60">
              Check-in {HOTEL_INFO.hours.checkIn} · Check-out {HOTEL_INFO.hours.checkOut}
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 text-xs text-elara-ivory/60 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {HOTEL_INFO.name}. All rights reserved.</p>
          <div className="flex flex-wrap gap-6">
            {HOTEL_INFO.socials.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target={item.href.startsWith('http') ? '_blank' : undefined}
                rel={item.href.startsWith('http') ? 'noreferrer' : undefined}
                className="font-ui uppercase tracking-[0.14em] transition-colors hover:text-elara-gold-light"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;

