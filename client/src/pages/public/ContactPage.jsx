import { useEffect, useState } from 'react';
import {
  ArrowUpRightIcon,
  BookOpenTextIcon,
  ClockIcon,
  EnvelopeIcon,
  GlobeSimpleIcon,
  InstagramLogoIcon,
  MapPinIcon,
  PhoneIcon,
  PinterestLogoIcon,
} from '@phosphor-icons/react';
import { HOTEL_INFO } from '../../constants/hotelInfo.js';
import { getPublicSettings, submitContactInquiry } from '../../services/api/hotelService.js';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import Button from '../../components/common/Button.jsx';
import StatusBanner from '../../components/common/StatusBanner.jsx';
import { focusFirstInvalidField } from '../../utils/formAccessibility.js';

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  topic: 'Suite Reservation Inquiry',
  message: '',
  website: '',
};

const SOCIAL_ICON_MAP = {
  Instagram: InstagramLogoIcon,
  Pinterest: PinterestLogoIcon,
  Journal: BookOpenTextIcon,
};

/**
 * Contact Page (/contact) with an accessible concierge inquiry form,
 * property coordinates, concierge contacts, map placeholder, and social links.
 */
function ContactPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submissionStatus, setSubmissionStatus] = useState(null);
  const [settings, setSettings] = useState(null);
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    getPublicSettings()
      .then((res) => {
        setSettings(res?.settings || null);
      })
      .catch((requestError) => {
        if (requestError?.response?.status === 404) {
          setSettings(null);
          return;
        }
        setSettingsError('Property contact details could not be loaded from the server.');
      });
  }, []);

  const propertyInfo = settings || HOTEL_INFO;

  const validate = () => {
    const next = {};
    if (!form.fullName.trim()) next.fullName = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Please provide a valid email address.';
    }
    if (form.message.trim().length < 15) {
      next.message = 'Please share a brief note (at least 15 characters).';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalidField(
        {
          'contact-name': next.fullName,
          'contact-email': next.email,
          'contact-message': next.message,
        },
        ['contact-name', 'contact-email', 'contact-message']
      );
      return false;
    }
    return true;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmissionStatus(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const result = await submitContactInquiry(form);
      setSubmissionStatus(result);
      if (result.delivered) {
        setForm(INITIAL_FORM);
      }
    } catch {
      setSubmissionStatus({
        delivered: false,
        message: 'Unable to reach the concierge endpoint right now. Please try again later.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-28 pb-20 sm:pt-32">
      <section className="border-b elara-hairline pb-12">
        <div className="elara-container">
          <SectionHeader
            eyebrow="Concierge & Inquiries"
            title="We are here to shape your stay."
            description="Reach our concierge team regarding suite preferences, private celebrations, dietary arrangements, or airport transfers."
          />
        </div>
      </section>

      <section className="pt-12">
        <div className="elara-container grid gap-12 lg:grid-cols-12">
          {/* Contact Form */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-xl border elara-hairline bg-white p-6 shadow-card sm:p-10 space-y-6"
            >
              <div>
                <h2 className="font-display text-2xl text-elara-dark">Send a message</h2>
                <p className="mt-1 text-sm text-elara-muted">
                  Share a few details and our concierge team will reply shortly.
                </p>
              </div>

              <div className="absolute -left-[9999px]" aria-hidden="true">
                <label htmlFor="contact-website">Website</label>
                <input
                  id="contact-website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
                  >
                    Full name *
                  </label>
                  <input
                    id="contact-name"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    value={form.fullName}
                    onChange={(e) => {
                      setForm({ ...form, fullName: e.target.value });
                      setErrors((prev) => ({ ...prev, fullName: undefined }));
                    }}
                    placeholder="Ananya Sen"
                    aria-invalid={Boolean(errors.fullName)}
                    aria-describedby={errors.fullName ? 'contact-name-error' : undefined}
                    className="w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/50 px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                    required
                  />
                  {errors.fullName && (
                    <p id="contact-name-error" className="mt-1 text-xs text-red-700">{errors.fullName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="contact-email"
                    className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
                  >
                    Email address *
                  </label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      setErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    placeholder="ananya@example.com"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'contact-email-error' : undefined}
                    className="w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/50 px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                    required
                  />
                  {errors.email && (
                    <p id="contact-email-error" className="mt-1 text-xs text-red-700">{errors.email}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="contact-phone"
                    className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
                  >
                    Phone (optional)
                  </label>
                  <input
                    id="contact-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/50 px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-topic"
                    className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
                  >
                    Inquiry topic
                  </label>
                  <select
                    id="contact-topic"
                    value={form.topic}
                    onChange={(e) => setForm({ ...form, topic: e.target.value })}
                    className="w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/50 px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                  >
                    <option>Suite Reservation Inquiry</option>
                    <option>Veranda Dining & Private Tables</option>
                    <option>Botanical Spa Appointments</option>
                    <option>Retreats & Atelier Gatherings</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
                >
                  Message *
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  rows={5}
                  value={form.message}
                  onChange={(e) => {
                    setForm({ ...form, message: e.target.value });
                    setErrors((prev) => ({ ...prev, message: undefined }));
                  }}
                  placeholder="Share preferred travel dates, suite wishes, or special requests..."
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby={errors.message ? 'contact-message-error' : undefined}
                  className="w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/50 px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                  required
                />
                {errors.message && (
                  <p id="contact-message-error" className="mt-1 text-xs text-red-700">{errors.message}</p>
                )}
              </div>

              <Button type="submit" variant="primary" size="lg" className="w-full sm:w-auto" disabled={submitting}>
                {submitting ? 'Sending…' : 'Send inquiry'}
              </Button>

              {submissionStatus && (
                <StatusBanner
                  title={submissionStatus.delivered ? 'Inquiry Sent' : 'Inquiry not sent'}
                  variant={submissionStatus.delivered ? 'success' : 'error'}
                >
                  {submissionStatus.message}
                </StatusBanner>
              )}
            </form>
          </div>

          {/* Address, Direct Contacts & Location */}
          <aside className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border elara-hairline bg-white p-6 shadow-card sm:p-8 space-y-5">
              <h2 className="font-display text-2xl text-elara-dark">Property coordinates</h2>
              {settingsError && (
                <p role="alert" className="text-xs text-red-800">{settingsError}</p>
              )}
              <div className="space-y-4 text-sm text-elara-charcoal">
                <div className="flex items-start gap-3">
                  <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
                  <div>
                    <p className="font-medium text-elara-dark">{propertyInfo.hotelName || HOTEL_INFO.name}</p>
                    <p className="text-elara-muted">{propertyInfo.address.street}</p>
                    <p className="text-elara-muted">
                      {propertyInfo.address.city}-{propertyInfo.address.postalCode},{' '}
                      {propertyInfo.address.region}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <PhoneIcon className="h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
                  <a
                    href={`tel:${propertyInfo.contact.phone.replace(/[^\d+]/g, '')}`}
                    className="transition-colors hover:text-elara-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
                  >
                    {propertyInfo.contact.phone}
                  </a>
                </div>
                <div className="flex items-center gap-3">
                  <EnvelopeIcon className="h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
                  <a
                    href={`mailto:${propertyInfo.contact.conciergeEmail}`}
                    className="transition-colors hover:text-elara-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-elara-gold"
                  >
                    {propertyInfo.contact.conciergeEmail}
                  </a>
                </div>
                <div className="flex items-center gap-3">
                  <ClockIcon className="h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
                  <span>
                    Check-in {propertyInfo.hours.checkIn} · Check-out {propertyInfo.hours.checkOut}
                  </span>
                </div>
              </div>

              <div className="border-t elara-hairline pt-5">
                <p className="font-ui text-xs font-medium text-elara-gold mb-3">
                  Connect
                </p>
                <div className="flex flex-wrap gap-2.5 text-sm">
                  {(propertyInfo.socials || []).map((item) => {
                    const SocialIcon = SOCIAL_ICON_MAP[item.label] || GlobeSimpleIcon;
                    const isExternal = item.href.startsWith('http');
                    return (
                      <a
                        key={item.label}
                        href={item.href}
                        target={isExternal ? '_blank' : undefined}
                        rel={isExternal ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-2 rounded-full border border-elara-forest/15 bg-elara-ivory/75 px-3.5 py-2 text-sm text-elara-dark transition-colors hover:border-elara-gold hover:bg-white hover:text-elara-forest"
                      >
                        <SocialIcon className="h-4 w-4 shrink-0 text-elara-forest" aria-hidden="true" />
                        <span>{item.label}</span>
                        <span className="text-xs text-elara-muted">{item.handle}</span>
                        {isExternal && (
                          <ArrowUpRightIcon className="h-3.5 w-3.5 text-elara-muted" aria-hidden="true" />
                        )}
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Location & Directions */}
            <div className="rounded-xl border elara-hairline bg-elara-cream/70 p-6 sm:p-8">
              <p className="font-ui text-xs font-medium text-elara-gold">
                Location &amp; directions
              </p>
              <div className="mt-4 flex aspect-[16/10] flex-col items-center justify-center rounded-lg border elara-hairline bg-elara-ivory/85 p-6 text-center">
                <MapPinIcon className="h-7 w-7 text-elara-forest mb-2" aria-hidden="true" />
                <p className="font-display text-lg text-elara-dark">
                  22.5726° N, 88.4319° E
                </p>
                <p className="mt-1 text-xs text-elara-muted max-w-xs">
                  EM-4/1, Sector-V, Salt Lake City, Kolkata — 25 minutes from Netaji Subhas Chandra Bose International Airport.
                </p>
                <a
                  href="https://maps.google.com/?q=EM-4/1+Sector-V+Salt+Lake+Kolkata+700091"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 text-xs font-medium text-elara-forest underline underline-offset-4 hover:text-elara-dark"
                >
                  Open in Google Maps
                </a>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}

export default ContactPage;

