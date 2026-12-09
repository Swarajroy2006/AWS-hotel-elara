import { Link } from 'react-router-dom';
import {
  BookOpenTextIcon,
  GlobeSimpleIcon,
  InstagramLogoIcon,
  MapPinIcon,
  PhoneIcon,
  PinterestLogoIcon,
} from '@phosphor-icons/react';
import { ACADEMIC_PROJECT, INSTITUTIONS } from '../../constants/academicInfo.js';
import { HOTEL_INFO } from '../../constants/hotelInfo.js';
import { ROUTES } from '../../constants/routes.js';
import awsLogo from '../../assets/images/logo/Amazon-Web-Services-AWS-Logo.png';

const QUICK_LINKS = [
  { label: 'Home', to: ROUTES.HOME },
  { label: 'Rooms', to: ROUTES.ROOMS },
  { label: 'Bookings', to: `${ROUTES.GUEST_ACCOUNT}?view=bookings` },
  { label: 'About Us', to: ROUTES.ABOUT },
  { label: 'Contact', to: ROUTES.CONTACT },
];

const FOOTER_LINK_CLASS =
  'transition-colors hover:text-elara-gold-light focus-visible:text-elara-gold-light';

const SOCIAL_ICON_MAP = {
  Instagram: InstagramLogoIcon,
  Pinterest: PinterestLogoIcon,
  Journal: BookOpenTextIcon,
};

export function Footer() {
  return (
    <footer className="bg-elara-dark text-elara-ivory">
      <div className="elara-container py-14 sm:py-16">
        <div className="grid gap-10 border-b border-elara-ivory/15 pb-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <section aria-labelledby="footer-brand" className="space-y-4 sm:col-span-2 lg:col-span-4">
            <h2 id="footer-brand">
              <img
                src={HOTEL_INFO.logo.wordmark}
                alt="Hotel Elara, Salt Lake City, Kolkata"
                width={176}
                height={53}
                className="h-auto w-44 object-contain"
              />
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-elara-ivory/75">
              A student-built hotel booking and management web application developed by Team 04
              during an AWS Internship.
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-sm">
              <Link to={ROUTES.ABOUT} className={FOOTER_LINK_CLASS}>
                About Us
              </Link>
              <a
                href={ACADEMIC_PROJECT.website}
                target="_blank"
                rel="noopener noreferrer"
                className={FOOTER_LINK_CLASS}
              >
                Project website
              </a>
            </div>
            <div className="flex items-center gap-2.5 pt-2">
              {HOTEL_INFO.socials.map((item) => {
                const SocialIcon = SOCIAL_ICON_MAP[item.label] || GlobeSimpleIcon;
                const isExternal = item.href.startsWith('http');
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    aria-label={`${item.label} (${item.handle})`}
                    title={`${item.label} (${item.handle})`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-elara-ivory/20 text-elara-ivory/80 transition-colors hover:border-elara-gold hover:bg-elara-ivory/10 hover:text-elara-gold-light"
                  >
                    <SocialIcon className="h-4 w-4" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </section>

          <nav aria-labelledby="footer-quick-links" className="lg:col-span-2">
            <h2
              id="footer-quick-links"
              className="mb-4 font-ui text-xs font-medium tracking-[0.14em] text-elara-gold"
            >
              Quick Links
            </h2>
            <ul className="space-y-2.5 text-sm text-elara-ivory/80">
              {QUICK_LINKS.map((link) => (
                <li key={link.label}>
                  <Link to={link.to} className={FOOTER_LINK_CLASS}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <section aria-labelledby="footer-academic" className="lg:col-span-3">
            <h2
              id="footer-academic"
              className="mb-4 font-ui text-xs font-medium tracking-[0.14em] text-elara-gold"
            >
              Academic Information
            </h2>
            <ul className="space-y-2.5 text-sm leading-relaxed text-elara-ivory/80">
              <li>{ACADEMIC_PROJECT.team}</li>
              <li>{ACADEMIC_PROJECT.internship}</li>
              <li>{ACADEMIC_PROJECT.semester}</li>
              <li>{INSTITUTIONS.college.name}</li>
              <li>MAKAUT</li>
            </ul>
          </section>

          <section aria-labelledby="footer-contact" className="space-y-3 text-sm text-elara-ivory/80 lg:col-span-3">
            <h2
              id="footer-contact"
              className="mb-4 font-ui text-xs font-medium tracking-[0.14em] text-elara-gold"
            >
              Contact & Institutions
            </h2>
            <a
              href={`tel:${INSTITUTIONS.college.phone.replace(/[^\d+]/g, '')}`}
              className={`flex min-h-11 items-center gap-2.5 ${FOOTER_LINK_CLASS}`}
            >
              <PhoneIcon className="h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
              <span>{INSTITUTIONS.college.phone}</span>
            </a>
            <p className="flex items-start gap-2.5 leading-relaxed">
              <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
              <span>{INSTITUTIONS.college.address}</span>
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <a
                href={INSTITUTIONS.college.website}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex min-h-11 items-center ${FOOTER_LINK_CLASS}`}
              >
                Techno India website
              </a>
              <a
                href={INSTITUTIONS.university.website}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex min-h-11 items-center ${FOOTER_LINK_CLASS}`}
              >
                MAKAUT website
              </a>
            </div>
          </section>
        </div>

        <div className="flex flex-col justify-between gap-5 pt-6 md:flex-row md:items-center">
          <p className="text-xs leading-relaxed text-elara-ivory/60">
            © 2026 Hotel Elara | Team 04 – Six Of A Kind | Academic AWS Internship Project
          </p>

          <div className="flex flex-wrap items-center gap-3" aria-label="Institution and internship logos">
            <a
              href={INSTITUTIONS.college.website}
              target="_blank"
              rel="noopener noreferrer"
              title={INSTITUTIONS.college.name}
              className="inline-flex h-10 items-center rounded-lg bg-white/95 px-3 py-1.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-white motion-reduce:transform-none"
            >
              <img
                src={INSTITUTIONS.college.logo}
                alt="Techno India logo"
                width={96}
                height={28}
                className="h-7 w-auto object-contain"
                loading="lazy"
              />
            </a>
            <a
              href={INSTITUTIONS.college.website}
              target="_blank"
              rel="noopener noreferrer"
              title="BCA Department, Techno India"
              className="inline-flex h-10 items-center rounded-lg bg-white/95 px-3 py-1.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-white motion-reduce:transform-none"
            >
              <img
                src={INSTITUTIONS.college.departmentLogo}
                alt="BCA department logo"
                width={96}
                height={28}
                className="h-7 w-auto object-contain"
                loading="lazy"
              />
            </a>
            <a
              href={INSTITUTIONS.university.website}
              target="_blank"
              rel="noopener noreferrer"
              title={INSTITUTIONS.university.name}
              className="inline-flex h-10 items-center rounded-lg bg-white/95 px-3 py-1.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-white motion-reduce:transform-none"
            >
              <img
                src={INSTITUTIONS.university.logo}
                alt="MAKAUT logo"
                width={96}
                height={28}
                className="h-7 w-auto object-contain"
                loading="lazy"
              />
            </a>
            <a
              href="https://aws.amazon.com/"
              target="_blank"
              rel="noopener noreferrer"
              title="Amazon Web Services"
              className="inline-flex h-10 items-center rounded-lg bg-white/95 px-3 py-1.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-white motion-reduce:transform-none"
            >
              <img
                src={awsLogo}
                alt="Amazon Web Services logo"
                width={56}
                height={34}
                className="h-7 w-auto object-contain"
                loading="lazy"
              />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
