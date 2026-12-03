import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Quote, Sparkles } from 'lucide-react';
import { HOTEL_INFO } from '../../constants/hotelInfo.js';
import { MEDIA_ASSETS } from '../../constants/media.js';
import { ROUTES } from '../../constants/routes.js';
import { getFeaturedRooms } from '../../services/api/roomsService.js';
import {
  getDiningOverview,
  getFacilities,
  getGalleryImages,
  getTestimonials,
} from '../../services/api/hotelService.js';
import Button from '../../components/common/Button.jsx';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import BookingSearchBar from '../../components/booking/BookingSearchBar.jsx';
import RoomCard from '../../components/rooms/RoomCard.jsx';
import FacilityCard from '../../components/common/FacilityCard.jsx';
import LightboxModal from '../../components/common/LightboxModal.jsx';

/**
 * Public Homepage (/) implementing all 11 editorial luxury hotel sections.
 */
function HomePage() {
  const [featuredRooms, setFeaturedRooms] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [dining, setDining] = useState(null);
  const [gallery, setGallery] = useState([]);
  const [testimonials, setTestimonials] = useState([]);
  const [lightboxIndex, setLightboxIndex] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      getFeaturedRooms(),
      getFacilities(),
      getDiningOverview(),
      getGalleryImages(),
      getTestimonials(),
    ]).then(([roomsRes, facRes, diningRes, galRes, testRes]) => {
      if (!active) return;
      setFeaturedRooms(roomsRes.rooms.slice(0, 3));
      setFacilities(facRes.facilities.slice(0, 4));
      setDining(diningRes.dining);
      setGallery(galRes.images);
      setTestimonials(testRes.testimonials);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      {/* 2. Hero Section */}
      <section
        aria-label="Hotel Elara Introduction"
        className="relative flex min-h-[86vh] items-center bg-elara-dark pt-24 pb-28 sm:pb-36"
      >
        <img
          src={MEDIA_ASSETS.heroSanctuary}
          alt="Hotel Elara sanctuary reception lounge at twilight"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-elara-dark/75 via-elara-dark/60 to-elara-dark/85"
        />

        <div className="elara-container relative z-10 text-center text-elara-ivory">
          <p className="font-ui text-xs font-medium uppercase tracking-[0.28em] text-elara-gold-light">
            Carmel-by-the-Sea · Coastal Sanctuary
          </p>
          <h1 className="mt-4 font-display text-4xl font-normal tracking-[0.08em] uppercase sm:text-6xl lg:text-7xl">
            {HOTEL_INFO.name.toUpperCase()}
          </h1>
          <p className="mt-4 font-editorial italic text-2xl text-elara-gold-light sm:text-3xl">
            {HOTEL_INFO.tagline}
          </p>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-elara-ivory/90 sm:text-lg">
            &ldquo;{HOTEL_INFO.heroSubcopy}&rdquo;
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button to={ROUTES.ROOMS} variant="gold" size="lg" className="w-full sm:w-auto">
              Explore Rooms
            </Button>
            <Button
              to={`${ROUTES.ROOMS}#catalog`}
              variant="outline-light"
              size="lg"
              className="w-full sm:w-auto"
            >
              Book Your Stay
            </Button>
          </div>
        </div>
      </section>

      {/* 3. Booking Search Widget UI */}
      <section aria-label="Availability Search" className="relative z-20 -mt-14 sm:-mt-16">
        <div className="elara-container">
          <BookingSearchBar mode="hero" />
        </div>
      </section>

      {/* 4. Hotel Introduction */}
      <section className="elara-section">
        <div className="elara-container grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-6 space-y-6">
            <SectionHeader
              eyebrow="The Sanctuary"
              title="Architecture shaped by stillness, light, and coastal timber."
              description="Tucked along a quiet cypress ridge above the Pacific mist, Hotel Elara comprises twenty-eight thoughtfully proportioned suites, a saltwater courtyard pool, and a seasonal hearth dining room."
            />
            <p className="max-w-xl text-base leading-relaxed text-elara-muted">
              Rather than spectacle, we build for quiet permanence—hand-troweled lime plaster, smoked white oak, organic Belgian linen, and warm unhurried hospitality from the moment you cross our threshold.
            </p>
            <div className="grid grid-cols-1 gap-5 border-t elara-hairline pt-6 max-w-lg sm:grid-cols-3">
              <div>
                <p className="font-display text-3xl text-elara-forest">28</p>
                <p className="mt-1 font-ui text-xs uppercase tracking-[0.14em] text-elara-muted">
                  Private Suites
                </p>
              </div>
              <div>
                <p className="font-display text-3xl text-elara-forest">2.4</p>
                <p className="mt-1 font-ui text-xs uppercase tracking-[0.14em] text-elara-muted">
                  Acres of Gardens
                </p>
              </div>
              <div>
                <p className="font-display text-3xl text-elara-forest">24h</p>
                <p className="mt-1 font-ui text-xs uppercase tracking-[0.14em] text-elara-muted">
                  Concierge Care
                </p>
              </div>
            </div>
            <div className="pt-2">
              <Link
                to={ROUTES.ABOUT}
                className="inline-flex items-center gap-2 font-ui text-xs font-medium uppercase tracking-[0.16em] text-elara-forest hover:text-elara-gold transition-colors"
              >
                Read Our Story
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-sm border elara-hairline bg-elara-cream aspect-[4/3]">
              <img
                src={MEDIA_ASSETS.aboutArchitecture}
                alt="Hotel Elara stone colonnade and arched entry"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Featured Rooms */}
      <section className="elara-section bg-elara-cream/55 border-y elara-hairline">
        <div className="elara-container">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <SectionHeader
              eyebrow="Accommodations"
              title="Restorative rooms & signature suites"
              description="Each residence balances generous natural light, tactile natural finishes, and serene views of our cypress gardens or reflecting courtyard."
            />
            <Button to={ROUTES.ROOMS} variant="outline" size="md" className="self-start">
              View All Suites
            </Button>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {featuredRooms.map((room) => (
              <RoomCard key={room.roomId} room={room} />
            ))}
          </div>
        </div>
      </section>

      {/* 6. Hotel Facilities */}
      <section className="elara-section">
        <div className="elara-container">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <SectionHeader
              eyebrow="Sanctuary Amenities"
              title="Designed for restoration and quiet ritual"
              description="From our heated mineral limestone pool to the cedarwood botanical spa, every space invites you to slow your cadence."
            />
            <Button to={ROUTES.FACILITIES} variant="outline" size="md" className="self-start">
              All Facilities
            </Button>
          </div>

          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {facilities.map((facility) => (
              <FacilityCard key={facility.id} facility={facility} compact />
            ))}
          </div>
        </div>
      </section>

      {/* 7. Dining Section */}
      {dining && (
        <section className="elara-section bg-elara-dark text-elara-ivory">
          <div className="elara-container grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-6 order-2 lg:order-1 grid grid-cols-2 gap-4">
              <div className="overflow-hidden rounded-sm aspect-[4/5] bg-elara-forest/30">
                <img
                  src={MEDIA_ASSETS.dining.interior}
                  alt="Veranda dining room at Hotel Elara"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="mt-8 overflow-hidden rounded-sm aspect-[4/5] bg-elara-forest/30">
                <img
                  src={MEDIA_ASSETS.dining.cocktail}
                  alt="Botanical apéritif at the Conservatory Bar"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-6 order-1 lg:order-2 space-y-6">
              <SectionHeader
                eyebrow="Culinary Table"
                title={dining.restaurantName}
                description={dining.chefNote}
                theme="dark"
              />
              <div className="border-y border-elara-ivory/15 py-5 space-y-2.5">
                {dining.openingHours.map((slot) => (
                  <div
                    key={slot.service}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-elara-ivory/85">{slot.service}</span>
                    <span className="font-ui text-xs tracking-[0.12em] text-elara-gold-light">
                      {slot.hours}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-2">
                <Button to={ROUTES.DINING} variant="gold" size="lg">
                  Explore Seasonal Menu
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 8. Image Gallery */}
      <section className="elara-section">
        <div className="elara-container">
          <SectionHeader
            eyebrow="Visual Journal"
            title="Moments across the property"
            description="Select any photograph to view in full detail."
            align="center"
          />

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {gallery.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxIndex(index)}
                className="group relative overflow-hidden rounded-sm border elara-hairline bg-elara-cream aspect-[4/3] text-left"
                aria-label={`Open ${item.title} in image viewer`}
              >
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.04]"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-elara-dark/80 via-elara-dark/30 to-transparent p-5 text-elara-ivory opacity-95 transition-opacity">
                  <p className="font-ui text-[10px] uppercase tracking-[0.18em] text-elara-gold-light">
                    {item.category}
                  </p>
                  <p className="mt-0.5 font-display text-lg">{item.title}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Guest Testimonials */}
      <section className="elara-section bg-elara-cream/70 border-y elara-hairline">
        <div className="elara-container">
          <SectionHeader
            eyebrow="Guest Reflections"
            title="Words from recent stays"
            align="center"
          />

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {testimonials.map((item) => (
              <figure
                key={item.id}
                className="flex flex-col justify-between rounded-sm border elara-hairline bg-white p-7 sm:p-8"
              >
                <div>
                  <Quote className="h-5 w-5 text-elara-gold mb-4" aria-hidden="true" />
                  <blockquote className="font-editorial italic text-xl leading-relaxed text-elara-dark">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                </div>
                <figcaption className="mt-6 border-t elara-hairline pt-4">
                  <p className="font-ui text-xs font-semibold uppercase tracking-[0.14em] text-elara-forest">
                    {item.guest}
                  </p>
                  <p className="mt-0.5 text-xs text-elara-muted">
                    {item.origin} · {item.stayNote}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 10. Call to Action */}
      <section className="elara-section bg-elara-forest text-elara-ivory">
        <div className="elara-container text-center max-w-3xl">
          <Sparkles className="mx-auto h-5 w-5 text-elara-gold-light mb-4" aria-hidden="true" />
          <h2 className="font-display text-3xl sm:text-5xl font-normal leading-tight">
            Your coastal sanctuary awaits.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-elara-ivory/80">
            Browse our full suite collection or reach our concierge team to tailor an extended retreat, private dining evening, or wellness itinerary.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button to={ROUTES.ROOMS} variant="gold" size="lg" className="w-full sm:w-auto">
              Browse Rooms & Suites
            </Button>
            <Button to={ROUTES.CONTACT} variant="outline-light" size="lg" className="w-full sm:w-auto">
              Contact Concierge
            </Button>
          </div>
        </div>
      </section>

      <LightboxModal
        images={gallery}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onSelectIndex={setLightboxIndex}
      />
    </>
  );
}

export default HomePage;

