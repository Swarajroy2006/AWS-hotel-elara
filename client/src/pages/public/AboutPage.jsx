import { BriefcaseBusiness, Mail } from 'lucide-react';
import { MEDIA_ASSETS } from '../../constants/media.js';
import { ROUTES } from '../../constants/routes.js';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import Button from '../../components/common/Button.jsx';
import AssetImage from '../../components/common/AssetImage.jsx';

const TEAM_MEMBERS = [
  {
    name: 'Swaraj Roy',
    role: 'Team Lead',
    rollNumber: '30942724031',
    email: '30942724031.bca@ticollage.org',
    image: '/assets/members/Swaraj-Roy.jpeg',
    portfolio: 'https://swaraj.ai.in/',
    linkedIn: 'https://www.linkedin.com/in/swarajroy2006/',
    github: 'https://github.com/Swarajroy2006',
  },
  {
    name: 'Sworno Das',
    role: 'Member',
    rollNumber: '30942724049',
    email: '30942724049.bca@ticollage.org',
    image: '/assets/members/Sworno-Das.jpeg',
    portfolio: 'https://sworno.com/',
    linkedIn: 'https://linkedin.com/in/swornodas',
    github: 'https://github.com/SwornoDas',
  },
  {
    name: 'Suchismita Das',
    role: 'Member',
    rollNumber: '30942724036',
    email: '30942724036.bca@ticollage.org',
    image: '/assets/members/Suchismita-Das.jpeg',
    portfolio: 'https://suchismita.xyz/',
    linkedIn: 'https://www.linkedin.com/in/suchismita-das-276698318/',
    github: 'https://github.com/Suchismita4Das',
  },
  {
    name: 'Subhrajeet Biswas',
    role: 'Member',
    rollNumber: '30942724034',
    email: '30942724034.bca@ticollage.org',
    image: '/assets/members/Subhraajit%20Biswas.jpeg',
    portfolio: 'https://subhuitech.xyz/',
    linkedIn: 'https://www.linkedin.com/in/subhrajeetbiswas/',
    github: 'https://github.com/subh-ui',
  },
  {
    name: 'Tirthankar Narayan Basu',
    role: 'Member',
    rollNumber: '30942724053',
    email: '30942724053.bca@ticollage.org',
    image: '/assets/members/tirthankar',
    portfolio: 'https://tirthankar.xyz/',
    linkedIn: 'https://www.linkedin.com/in/tirthankar-narayan-basu-808633323/',
    github: 'https://github.com/TirthankarNarayanBasu',
  },
  {
    name: 'Sonam Kumari',
    role: 'Member',
    rollNumber: '30942724004',
    email: '30942724004.bca@ticollage.org',
    image: '/assets/members/sonamkumari.jpeg',
    portfolio: 'https://sonamkumari.xyz/',
    linkedIn: 'https://www.linkedin.com/in/sonam-kumari-2735883a4/',
    github: 'https://github.com/sonamk08',
  },
];

const PILLARS = [
  {
    title: 'Architectural Calm',
    body: 'Constructed from regional limestone, hand-plastered walls, and sustainably harvested oak, every corridor frames natural sky and foliage rather than ornament.',
  },
  {
    title: 'Thoughtful Hospitality',
    body: 'Warm attentiveness without intrusion. We remember how you take morning espresso, prefer your suite temperature, and give you room to breathe.',
  },
  {
    title: 'Coastal Stewardship',
    body: 'From solar-heated mineral pools to zero-plastic bath apothecaries and 40-mile culinary sourcing, quiet luxury begins with care for the landscape.',
  },
];

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-[18px] w-[18px]" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.35V9h3.414v1.561h.049c.476-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM3.555 9h3.558v11.452H3.555z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-[18px] w-[18px]" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.387.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.729.083-.729 1.205.084 1.838 1.237 1.838 1.237 1.07 1.835 2.809 1.305 3.495.998.108-.776.418-1.305.762-1.605-2.665-.3-5.467-1.333-5.467-5.931 0-1.31.468-2.381 1.236-3.221-.124-.303-.536-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.655 1.652.243 2.873.12 3.176.77.84 1.235 1.911 1.235 3.221 0 4.61-2.807 5.628-5.479 5.921.43.372.823 1.102.823 2.222 0 1.604-.015 2.896-.015 3.286 0 .321.216.694.825.576C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

/**
 * About Page (/about) sharing Hotel Elara's story, philosophy, brand identity, and guest experience.
 */
function AboutPage() {
  return (
    <div className="pt-28 pb-20 sm:pt-32">
      {/* Intro */}
      <section className="border-b elara-hairline pb-14">
        <div className="elara-container grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-6">
            <SectionHeader
              eyebrow="Our Story"
              title="Built as an antidote to hurried travel."
              description="Hotel Elara began with a simple architectural sketch on a coastal ridge—private suites gathered around olive trees, still water, and morning sunlight."
            />
            <p className="text-base leading-relaxed text-elara-muted">
              Opened as a family-stewarded boutique retreat, Elara draws inspiration from Mediterranean monasteries and California coastal timber houses. We believe the rarest luxury today is unhurried silence paired with genuine human warmth.
            </p>
          </div>
          <div className="lg:col-span-6 overflow-hidden rounded-sm border elara-hairline aspect-[4/3] bg-elara-cream">
            <AssetImage
              src={MEDIA_ASSETS.heroSanctuary}
              alt="Hotel Elara warm limestone sanctuary"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Philosophy Pillars */}
      <section className="elara-section bg-elara-cream/60 border-b elara-hairline">
        <div className="elara-container">
          <SectionHeader
            eyebrow="Hospitality Philosophy"
            title="Three principles guiding every stay"
          />

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-sm border elara-hairline bg-white p-7 sm:p-8"
              >
                <span className="block h-px w-10 bg-elara-gold mb-5" aria-hidden="true" />
                <h3 className="font-display text-2xl text-elara-dark">{pillar.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-elara-muted">{pillar.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Brand Identity & Experience */}
      <section className="elara-section">
        <div className="elara-container grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6 overflow-hidden rounded-sm border elara-hairline aspect-[4/3] bg-elara-cream">
            <AssetImage
              src={MEDIA_ASSETS.facilities.garden}
              alt="Hotel Elara courtyard gardens and terrace"
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="lg:col-span-6 space-y-6">
            <SectionHeader
              eyebrow="The Elara Experience"
              title="From first light to evening hearth."
              description="Mornings begin with cardamom brioche and wildflower tea delivered quietly to your terrace. Afternoons unfold between the cypress gardens, mineral pool, and cedar sauna before candlelight settles over Veranda."
            />
            <div className="flex flex-wrap gap-3 pt-2">
              <Button to={ROUTES.ROOMS} variant="primary" size="md">
                Explore Suites
              </Button>
              <Button to={ROUTES.FACILITIES} variant="outline" size="md">
                View Facilities
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="elara-section border-t elara-hairline bg-elara-cream/60">
        <div className="elara-container">
          <SectionHeader
            eyebrow="Our Team"
            title="The people behind the experience"
            description="Meet the team and explore their professional profiles."
          />

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {TEAM_MEMBERS.map((member) => (
              <article
                key={member.rollNumber}
                className={`overflow-hidden rounded-sm border bg-white ${
                  member.role === 'Team Lead' ? 'border-elara-gold/60' : 'elara-hairline'
                }`}
              >
                <div className="aspect-[4/3] overflow-hidden bg-elara-cream">
                  <AssetImage
                    src={member.image}
                    alt={`${member.name}, ${member.role}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl text-elara-dark">{member.name}</h3>
                      <p className="mt-1 text-sm text-elara-muted">{member.role}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-elara-cream px-3 py-1 text-xs text-elara-dark">
                      {member.rollNumber}
                    </span>
                  </div>
                  <a
                    href={`mailto:${member.email}`}
                    className="mt-4 inline-flex items-center gap-2 text-sm text-elara-muted transition-colors hover:text-elara-forest"
                  >
                    <Mail size={15} aria-hidden="true" />
                    <span>{member.email}</span>
                  </a>
                  <div className="mt-5 flex items-center gap-2 border-t elara-hairline pt-4">
                    {member.linkedIn && (
                      <a
                        href={member.linkedIn}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`LinkedIn profile for ${member.name}`}
                        title="LinkedIn"
                        className="rounded-full p-2 text-elara-muted transition-colors hover:bg-elara-cream hover:text-elara-forest"
                      >
                        <LinkedInIcon />
                      </a>
                    )}
                    {member.github && (
                      <a
                        href={member.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`GitHub profile for ${member.name}`}
                        title="GitHub"
                        className="rounded-full p-2 text-elara-muted transition-colors hover:bg-elara-cream hover:text-elara-forest"
                      >
                        <GitHubIcon />
                      </a>
                    )}
                    {member.portfolio && (
                      <a
                        href={member.portfolio}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Portfolio for ${member.name}`}
                        title="Portfolio"
                        className="rounded-full p-2 text-elara-muted transition-colors hover:bg-elara-cream hover:text-elara-forest"
                      >
                        <BriefcaseBusiness size={18} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default AboutPage;

