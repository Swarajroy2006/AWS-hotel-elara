import {
  ArrowUpRightIcon,
  BedIcon,
  BriefcaseIcon,
  CalendarCheckIcon,
  CloudIcon,
  CodeIcon,
  CrownIcon,
  DevicesIcon,
  EnvelopeIcon,
  GithubLogoIcon,
  LinkedinLogoIcon,
  MapPinIcon,
  PhoneIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import { ACADEMIC_PROJECT, INSTITUTIONS } from '../../constants/academicInfo.js';
import { HOTEL_INFO } from '../../constants/hotelInfo.js';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import AssetImage from '../../components/common/AssetImage.jsx';
import awsLogo from '../../assets/images/logo/Amazon-Web-Services-AWS-Logo.png';
import subhrajeetPhoto from '../../assets/images/members/Subhraajit Biswas.jpeg';
import sonamPhoto from '../../assets/images/members/sonamkumari.jpeg';
import suchismitaPhoto from '../../assets/images/members/Suchismita-Das.jpeg';
import swarajPhoto from '../../assets/images/members/Swaraj-Roy.jpeg';
import swornoPhoto from '../../assets/images/members/Sworno-Das.jpeg';
import tirthankarPhoto from '../../assets/images/members/tirthankar.jpeg';

const TEAM_MEMBERS = [
  {
    name: 'Swaraj Roy',
    role: 'Team Lead',
    rollNumber: '30942724031',
    email: '30942724031.bca@ticollage.org',
    image: swarajPhoto,
    portfolio: 'https://swaraj.ai.in/',
    linkedIn: 'https://www.linkedin.com/in/swarajroy2006/',
    github: 'https://github.com/Swarajroy2006',
  },
  {
    name: 'Sworno Das',
    role: 'Member',
    rollNumber: '30942724049',
    email: '30942724049.bca@ticollage.org',
    image: swornoPhoto,
    portfolio: 'https://sworno.com/',
    linkedIn: 'https://linkedin.com/in/swornodas',
    github: 'https://github.com/SwornoDas',
  },
  {
    name: 'Suchismita Das',
    role: 'Member',
    rollNumber: '30942724036',
    email: '30942724036.bca@ticollage.org',
    image: suchismitaPhoto,
    portfolio: 'https://suchismita.xyz/',
    linkedIn: 'https://www.linkedin.com/in/suchismita-das-276698318/',
    github: 'https://github.com/Suchismita4Das',
  },
  {
    name: 'Subhrajeet Biswas',
    role: 'Member',
    rollNumber: '30942724034',
    email: '30942724034.bca@ticollage.org',
    image: subhrajeetPhoto,
    portfolio: 'https://subhuitech.xyz/',
    linkedIn: 'https://www.linkedin.com/in/subhrajeetbiswas/',
    github: 'https://github.com/subh-ui',
  },
  {
    name: 'Tirthankar Narayan Basu',
    role: 'Member',
    rollNumber: '30942724053',
    email: '30942724053.bca@ticollage.org',
    image: tirthankarPhoto,
    portfolio: 'https://tirthankar.xyz/',
    linkedIn: 'https://www.linkedin.com/in/tirthankar-narayan-basu-808633323/',
    github: 'https://github.com/TirthankarNarayanBasu',
  },
  {
    name: 'Sonam Kumari',
    role: 'Member',
    rollNumber: '30942724004',
    email: '30942724004.bca@ticollage.org',
    image: sonamPhoto,
    portfolio: 'https://sonamkumari.xyz/',
    linkedIn: 'https://www.linkedin.com/in/sonam-kumari-2735883a4/',
    github: 'https://github.com/sonamk08',
  },
];

const PROJECT_CAPABILITIES = [
  {
    icon: CodeIcon,
    title: 'Full-stack development',
    body: 'A React and Vite frontend works with an Express API for the application’s hotel and guest workflows.',
  },
  {
    icon: CloudIcon,
    title: 'Cloud-based architecture',
    body: 'The production architecture supports AWS services, including DynamoDB persistence and S3 room-image storage.',
  },
  {
    icon: ShieldCheckIcon,
    title: 'Authentication and OTP',
    body: 'Guest accounts use authenticated sessions and one-time verification codes for registration and account flows.',
  },
  {
    icon: BedIcon,
    title: 'Room management',
    body: 'Guests can browse rooms and check availability, while administrators can manage room inventory.',
  },
  {
    icon: CalendarCheckIcon,
    title: 'Booking workflows',
    body: 'Guests can create and review reservations, and administrators can manage booking records.',
  },
  {
    icon: DevicesIcon,
    title: 'Responsive frontend',
    body: 'Responsive layouts support browsing and account workflows across desktop and mobile screens.',
  },
];

function LinkedInIcon() {
  return <LinkedinLogoIcon className="h-4 w-4" aria-hidden="true" />;
}

function GitHubIcon() {
  return <GithubLogoIcon className="h-4 w-4" aria-hidden="true" />;
}

/**
 * About Page (/about) sharing Hotel Elara's story, philosophy, brand identity, and guest experience.
 */
function AboutPage() {
  return (
    <div className="pt-16 sm:pt-20">
      <section className="relative overflow-hidden bg-elara-dark text-elara-ivory">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-elara-gold/10 blur-3xl"
        />
        <div className="elara-container relative grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-24">
          <div className="max-w-2xl">
            <div className="flex w-fit max-w-full items-center gap-3">
              <img
                src={awsLogo}
                alt="Amazon Web Services logo"
                width={53}
                height={32}
                className="h-8 w-auto shrink-0 object-contain"
              />
              <span className="h-8 w-px shrink-0 bg-elara-gold/60" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-elara-ivory">
                  {ACADEMIC_PROJECT.internship}
                </span>
                <span className="mt-0.5 block text-xs text-elara-ivory/65">
                  {ACADEMIC_PROJECT.semester}
                </span>
              </span>
            </div>
            <h1 className="mt-5 font-display text-4xl font-normal leading-tight sm:text-5xl lg:text-6xl">
              About {ACADEMIC_PROJECT.name}
            </h1>
            <p className="mt-5 max-w-xl font-editorial text-xl leading-relaxed text-elara-ivory/85 sm:text-2xl">
              {ACADEMIC_PROJECT.subtitle}
            </p>
            <p className="mt-5 max-w-xl text-sm leading-7 text-elara-ivory/75 sm:text-base">
              Hotel Elara is an academic initiative developed by a six-member team during an AWS Internship.
              It explores the design and implementation of a hotel booking and management web application.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href={ACADEMIC_PROJECT.website}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-11 items-center gap-2 rounded-lg border border-elara-gold/50 bg-elara-forest/70 px-5 py-2.5 text-sm font-medium text-elara-ivory transition-all duration-300 hover:-translate-y-0.5 hover:border-elara-gold-light hover:bg-elara-forest hover:text-elara-gold-light motion-reduce:transform-none"
              >
                <span>Visit the project website</span>
                <ArrowUpRightIcon
                  className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none"
                  aria-hidden="true"
                />
              </a>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-elara-ivory/10 pt-5">
              <ul aria-label="Team 04 members" className="flex items-center pl-1">
                {TEAM_MEMBERS.map((member) => (
                  <li key={member.rollNumber} className="relative -ml-3 first:ml-0">
                    <img
                      src={member.image}
                      alt={member.name}
                      width={44}
                      height={44}
                      loading="lazy"
                      className={`h-11 w-11 rounded-full border-2 border-elara-dark object-cover object-[center_25%] shadow-sm ${
                        member.role === 'Team Lead' ? 'ring-1 ring-elara-gold' : ''
                      }`}
                    />
                  </li>
                ))}
              </ul>
              <div>
                <p className="text-sm font-medium text-elara-ivory">
                  The six people behind Hotel Elara
                </p>
                <a
                  href="#team-showcase"
                  className="mt-1 inline-flex min-h-10 items-center text-xs font-medium text-elara-gold-light underline decoration-elara-gold/60 underline-offset-4 transition-colors hover:text-elara-ivory"
                >
                  Meet the team
                </a>
              </div>
            </div>
          </div>
          <div className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-elara-ivory/15 bg-[#00102b] shadow-float transition-all duration-500 hover:-translate-y-1 hover:border-elara-gold/40 motion-reduce:transform-none">
            <img
              src={HOTEL_INFO.logo.scenic}
              alt="Hotel Elara logo above a Kolkata lakeside skyline at night"
              width={1536}
              height={1024}
              className="h-full w-full object-contain transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
            />
          </div>
        </div>
      </section>

      <section className="elara-section">
        <div className="elara-container">
          <SectionHeader
            eyebrow="About the project"
            title="A practical exploration of hotel booking technology"
            description="The project brings guest-facing booking flows and administrative tools together in a full-stack web application."
          />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PROJECT_CAPABILITIES.map(({ icon: CapabilityIcon, title, body }) => (
              <article
                key={title}
                className="group rounded-2xl border elara-hairline bg-white p-6 shadow-card transition-all duration-300 ease-out hover:-translate-y-1 hover:border-elara-gold/50 hover:shadow-float motion-reduce:transform-none sm:p-7"
              >
                <div className="mb-5 flex items-center justify-between gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-elara-ivory text-elara-forest transition-all duration-300 group-hover:scale-105 group-hover:bg-elara-forest group-hover:text-elara-gold-light motion-reduce:transform-none">
                    <CapabilityIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    className="h-0.5 w-8 rounded-full bg-elara-gold/60 transition-all duration-300 group-hover:w-12 group-hover:bg-elara-gold"
                    aria-hidden="true"
                  />
                </div>
                <h3 className="font-display text-xl text-elara-dark transition-colors duration-200 group-hover:text-elara-forest">
                  {title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-elara-muted">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y elara-hairline bg-elara-cream/60 py-14 sm:py-18">
        <div className="elara-container grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <div>
            <p className="font-ui text-xs font-medium text-elara-gold">
              Academic information
            </p>
            <h2 className="mt-3 font-display text-3xl font-normal leading-tight text-elara-dark sm:text-4xl">
              Built as a team internship project.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-elara-muted">
              Hotel Elara was developed by students as part of their semester internship work.
              It is an academic project, not a hotel operated by either institution.
            </p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              ['Semester', ACADEMIC_PROJECT.semester],
              ['Internship', ACADEMIC_PROJECT.internship],
              ['Team', ACADEMIC_PROJECT.team],
              ['Team size', `${ACADEMIC_PROJECT.teamSize} members`],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border elara-hairline bg-white/85 p-5 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-elara-gold/50 hover:bg-white hover:shadow-float motion-reduce:transform-none"
              >
                <dt className="text-xs font-medium text-elara-muted">{label}</dt>
                <dd className="mt-1.5 font-display text-xl text-elara-dark">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="team-showcase" className="elara-section">
        <div className="elara-container">
          <SectionHeader
            eyebrow="Team 04"
            title="Meet Our Team"
            description="Six teammates contributing to the Hotel Elara internship project."
          />
          <div className="mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {TEAM_MEMBERS.map((member) => (
              <article
                key={member.rollNumber}
                className={`group overflow-hidden rounded-2xl border bg-white shadow-card transition-all duration-300 ease-out hover:-translate-y-1.5 hover:shadow-float motion-reduce:transform-none ${
                  member.role === 'Team Lead'
                    ? 'border-elara-gold/70 hover:border-elara-gold'
                    : 'elara-hairline hover:border-elara-gold/50'
                }`}
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-elara-cream sm:aspect-[4/3]">
                  <AssetImage
                    src={member.image}
                    alt={`${member.name}, ${member.role}`}
                    loading="lazy"
                    className="h-full w-full object-cover object-[center_25%] transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transform-none"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-elara-dark/30 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  />
                  {member.role === 'Team Lead' && (
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-elara-gold/40 bg-elara-dark/85 px-3 py-1 text-xs font-medium text-elara-gold-light backdrop-blur-sm">
                      <CrownIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Team Lead</span>
                    </span>
                  )}
                </div>
                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words font-display text-xl text-elara-dark transition-colors duration-200 group-hover:text-elara-forest">
                        {member.name}
                      </h3>
                      <p className="mt-1 text-sm text-elara-muted">{member.role}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-ui text-xs tabular-nums text-elara-muted">
                        {member.rollNumber}
                      </span>
                    </div>
                  </div>
                  <a
                    href={`mailto:${member.email}`}
                    className="mt-3 -mx-2 inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-lg px-2 text-sm text-elara-forest transition-colors duration-200 hover:bg-elara-ivory hover:text-elara-dark"
                  >
                    <EnvelopeIcon size={15} className="shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-all">{member.email}</span>
                  </a>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t elara-hairline pt-3.5">
                    {member.linkedIn && (
                      <a
                        href={member.linkedIn}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`LinkedIn profile for ${member.name}`}
                        title="LinkedIn"
                        className="group/social inline-flex min-h-11 items-center gap-1.5 rounded-full border elara-hairline bg-elara-ivory/50 px-3 py-1.5 text-xs font-medium text-elara-charcoal transition-all duration-200 hover:-translate-y-0.5 hover:border-elara-forest hover:bg-elara-forest hover:text-elara-ivory motion-reduce:transform-none"
                      >
                        <LinkedInIcon />
                        <span>LinkedIn</span>
                      </a>
                    )}
                    {member.github && (
                      <a
                        href={member.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`GitHub profile for ${member.name}`}
                        title="GitHub"
                        className="group/social inline-flex min-h-11 items-center gap-1.5 rounded-full border elara-hairline bg-elara-ivory/50 px-3 py-1.5 text-xs font-medium text-elara-charcoal transition-all duration-200 hover:-translate-y-0.5 hover:border-elara-forest hover:bg-elara-forest hover:text-elara-ivory motion-reduce:transform-none"
                      >
                        <GitHubIcon />
                        <span>GitHub</span>
                      </a>
                    )}
                    {member.portfolio && (
                      <a
                        href={member.portfolio}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Portfolio for ${member.name}`}
                        title="Portfolio"
                        className="group/social inline-flex min-h-11 items-center gap-1.5 rounded-full border elara-hairline bg-elara-ivory/50 px-3 py-1.5 text-xs font-medium text-elara-charcoal transition-all duration-200 hover:-translate-y-0.5 hover:border-elara-forest hover:bg-elara-forest hover:text-elara-ivory motion-reduce:transform-none"
                      >
                        <BriefcaseIcon size={15} aria-hidden="true" />
                        <span>Portfolio</span>
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t elara-hairline bg-elara-cream/60 py-14 sm:py-18">
        <div className="elara-container">
          <SectionHeader
            eyebrow="Academic institutions"
            title="Learning and collaboration"
            description="The academic institutions connected to this internship project."
          />
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <article className="group rounded-2xl border elara-hairline bg-white p-6 shadow-card transition-all duration-300 ease-out hover:-translate-y-1 hover:border-elara-gold/50 hover:shadow-float motion-reduce:transform-none sm:p-8">
              <div className="flex min-h-20 flex-wrap items-center gap-6">
                <img
                  src={INSTITUTIONS.college.logo}
                  alt="Techno India logo"
                  width={144}
                  height={64}
                  className="max-h-16 max-w-36 object-contain transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                  loading="lazy"
                />
                <img
                  src={INSTITUTIONS.college.departmentLogo}
                  alt="BCA department logo"
                  width={144}
                  height={64}
                  className="max-h-16 max-w-36 object-contain transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                  loading="lazy"
                />
              </div>
              <h3 className="mt-6 font-display text-2xl text-elara-dark transition-colors duration-200 group-hover:text-elara-forest">
                {INSTITUTIONS.college.name}
              </h3>
              <a
                href={INSTITUTIONS.college.website}
                target="_blank"
                rel="noopener noreferrer"
                className="group/link mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-elara-forest underline decoration-elara-gold underline-offset-4 transition-colors hover:text-elara-dark"
              >
                <span>Official website</span>
                <ArrowUpRightIcon
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5 motion-reduce:transform-none"
                  aria-hidden="true"
                />
              </a>
              <p className="mt-4 flex max-w-xl items-start gap-2 text-sm leading-relaxed text-elara-muted">
                <MapPinIcon className="mt-1 h-4 w-4 shrink-0 text-elara-gold" aria-hidden="true" />
                <span>{INSTITUTIONS.college.address}</span>
              </p>
              <a
                href={`tel:${INSTITUTIONS.college.phone.replace(/[^\d+]/g, '')}`}
                className="mt-2 inline-flex min-h-10 items-center gap-2 text-sm text-elara-muted transition-colors hover:text-elara-forest"
              >
                <PhoneIcon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
                <span>{INSTITUTIONS.college.phone}</span>
              </a>
            </article>
            <article className="group rounded-2xl border elara-hairline bg-white p-6 shadow-card transition-all duration-300 ease-out hover:-translate-y-1 hover:border-elara-gold/50 hover:shadow-float motion-reduce:transform-none sm:p-8">
              <div className="flex min-h-20 items-center">
                <img
                  src={INSTITUTIONS.university.logo}
                  alt="MAKAUT logo"
                  width={144}
                  height={64}
                  className="max-h-16 max-w-36 object-contain transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                  loading="lazy"
                />
              </div>
              <h3 className="mt-6 max-w-lg font-display text-2xl leading-snug text-elara-dark transition-colors duration-200 group-hover:text-elara-forest">
                {INSTITUTIONS.university.name}
              </h3>
              <a
                href={INSTITUTIONS.university.website}
                target="_blank"
                rel="noopener noreferrer"
                className="group/link mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-elara-forest underline decoration-elara-gold underline-offset-4 transition-colors hover:text-elara-dark"
              >
                <span>Official website</span>
                <ArrowUpRightIcon
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5 motion-reduce:transform-none"
                  aria-hidden="true"
                />
              </a>
            </article>
          </div>
        </div>
      </section>
    </div>
  );
}

export default AboutPage;

