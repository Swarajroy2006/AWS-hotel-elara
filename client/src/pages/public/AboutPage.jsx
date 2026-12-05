import { MEDIA_ASSETS } from '../../constants/media.js';
import { ROUTES } from '../../constants/routes.js';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import Button from '../../components/common/Button.jsx';
import AssetImage from '../../components/common/AssetImage.jsx';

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
    </div>
  );
}

export default AboutPage;

