import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '@phosphor-icons/react';
import { HOTEL_INFO } from '../../constants/hotelInfo.js';
import { MEDIA_ASSETS } from '../../constants/media.js';
import { DINING_FIXTURE } from '../../constants/temporaryFixtures.js';
import { ROUTES } from '../../constants/routes.js';
import { getFeaturedRooms } from '../../services/api/roomsService.js';
import {
  getDiningOverview,
  getFacilities,
  getGalleryImages,
  getPublicSettings,
} from '../../services/api/hotelService.js';
import Button from '../../components/common/Button.jsx';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import BookingSearchBar from '../../components/booking/BookingSearchBar.jsx';
import RoomCard from '../../components/rooms/RoomCard.jsx';
import FacilityCard from '../../components/common/FacilityCard.jsx';
import LightboxModal from '../../components/common/LightboxModal.jsx';
import AssetImage from '../../components/common/AssetImage.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';

/**
 * Public homepage with editorial hotel content and live room inventory.
 */
function HomePage() {
  const [featuredRooms, setFeaturedRooms] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [dining, setDining] = useState(null);
  const [gallery, setGallery] = useState([]);
  const [settings, setSettings] = useState(null);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState('');
  const [contentError, setContentError] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState(null);

  const loadHomeData = () => {
    setRoomsLoading(true);
    setRoomsError('');
    setContentError('');

    getFeaturedRooms()
      .then((roomsRes) => {
        setFeaturedRooms(roomsRes.rooms.slice(0, 3));
      })
      .catch(() => {
        setRoomsError('Featured rooms could not be loaded. Please try again.');
      })
      .finally(() => {
        setRoomsLoading(false);
      });

    const isNotFound = (reason) => reason?.response?.status === 404;

    Promise.allSettled([
      getFacilities(),
      getDiningOverview(),
      getGalleryImages(),
      getPublicSettings(),
    ]).then(([facRes, diningRes, galRes, settingsRes]) => {
      const unexpectedFailures = [facRes, diningRes, galRes, settingsRes].filter(
        (res) => res.status === 'rejected' && !isNotFound(res.reason)
      );

      setFacilities(facRes.status === 'fulfilled' ? (facRes.value.facilities || []).slice(0, 4) : []);
      setDining(
        diningRes.status === 'fulfilled'
          ? diningRes.value.dining || DINING_FIXTURE
          : isNotFound(diningRes.reason)
            ? DINING_FIXTURE
            : null
      );
      setGallery(galRes.status === 'fulfilled' ? galRes.value.images || [] : []);
      setSettings(settingsRes.status === 'fulfilled' ? settingsRes.value.settings || null : null);

      if (unexpectedFailures.length > 0) {
        setContentError('Hotel editorial content could not be loaded. Please try again.');
      }
    });
  };

  useEffect(() => {
    loadHomeData();
  }, []);

  return (
    <>
      {/* 2. Hero Section */}
      <section
        aria-label="Hotel Elara Introduction"
        className="relative flex min-h-[84vh] items-center bg-elara-dark pt-24 pb-28 sm:pb-36"
      >
        <AssetImage
          src={settings?.heroImage || MEDIA_ASSETS.homepageBackground}
          alt=""
          loading="eager"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-elara-dark/90 via-elara-dark/65 to-elara-dark/25"
        />

        <div className="elara-container relative z-10 text-center text-elara-ivory">
          <div className="mx-auto max-w-2xl">
            <p className="font-ui text-sm font-medium text-elara-gold-light">
              Salt Lake City · Kolkata
            </p>
            <h1 className="mt-4">
              <img
                src={HOTEL_INFO.logo.wordmark}
                alt="Hotel Elara, Salt Lake City, Kolkata"
                width={576}
                height={172}
                className="mx-auto h-auto w-full max-w-md object-contain sm:max-w-lg"
              />
            </h1>
            <p className="mt-4 font-editorial italic text-2xl text-elara-gold-light sm:text-3xl">
              {settings?.tagline || HOTEL_INFO.tagline}
            </p>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-elara-ivory/88 sm:text-lg">
              {settings?.heroSubcopy || HOTEL_INFO.heroSubcopy}
            </p>

            <div className="mt-8 flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-center">
              <Button to={ROUTES.ROOMS} variant="gold" size="lg" className="w-full sm:w-auto">
                Explore rooms
              </Button>
              <Button
                to={`${ROUTES.ROOMS}#catalog`}
                variant="outline-light"
                size="lg"
                className="w-full sm:w-auto"
              >
                Book your stay
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Booking Search Widget UI */}
      <section aria-label="Availability Search" className="relative z-20 -mt-14 sm:-mt-16">
        <div className="elara-container">
          <BookingSearchBar mode="hero" />
        </div>
      </section>
      {contentError && (
        <div className="elara-container mt-6">
          <ErrorState message={contentError} onRetry={loadHomeData} />
        </div>
      )}

      {/* 4. Hotel Introduction */}
      <section className="elara-section">
        <div className="elara-container grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-6 space-y-6">
            <SectionHeader
              eyebrow={settings?.aboutContent?.eyebrow || 'The Sanctuary'}
              title={settings?.aboutContent?.title || 'Architecture shaped by stillness, light, and warm timber.'}
              description={settings?.aboutContent?.description || 'Set in the leafy avenues of Salt Lake City, Kolkata, Hotel Elara pairs thoughtfully proportioned suites with a quiet courtyard pool and seasonal dining.'}
            />
            <p className="max-w-xl text-base leading-relaxed text-elara-muted">
              {settings?.aboutContent?.body || 'Rather than spectacle, we build for quiet permanence—hand-troweled lime plaster, smoked oak, breathable linen, and unhurried hospitality from the moment you arrive.'}
            </p>
            <div className="pt-2">
              <Link
                to={ROUTES.ABOUT}
                className="inline-flex items-center gap-2 font-ui text-sm font-medium text-elara-forest transition-colors hover:text-elara-gold"
              >
                Read our story
                <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl border elara-hairline bg-elara-cream shadow-card">
              <AssetImage
                src={settings?.aboutImage || MEDIA_ASSETS.aboutArchitecture}
                alt={settings?.aboutImageAsset?.altText || 'Hotel Elara stone colonnade and arched entry'}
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
            {roomsLoading ? (
              <div className="md:col-span-2 lg:col-span-3">
                <LoadingSkeleton rows={3} label="Loading featured rooms…" />
              </div>
            ) : roomsError ? (
              <div className="md:col-span-2 lg:col-span-3">
                <ErrorState message={roomsError} onRetry={loadHomeData} />
              </div>
            ) : featuredRooms.length ? (
              featuredRooms.map((room) => <RoomCard key={room.roomId} room={room} />)
            ) : (
              <p className="text-sm text-elara-muted">No featured rooms are available right now.</p>
            )}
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
            {facilities.length ? (
              facilities.map((facility) => (
                <FacilityCard key={facility.id} facility={facility} compact />
              ))
            ) : (
              <p className="text-sm text-elara-muted">Facility information is unavailable right now.</p>
            )}
          </div>
        </div>
      </section>

      {/* 7. Dining Section */}
      {dining && (
        <section className="elara-section bg-elara-dark text-elara-ivory">
          <div className="elara-container grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-6 order-2 lg:order-1 grid grid-cols-2 gap-4">
              <div className="overflow-hidden rounded-xl aspect-[4/5] bg-elara-forest/30">
                <AssetImage
                  src={dining.heroImage || MEDIA_ASSETS.dining.interior}
                  alt={dining.heroImageAsset?.altText || `${dining.restaurantName} dining room at Hotel Elara`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="mt-8 overflow-hidden rounded-xl aspect-[4/5] bg-elara-forest/30">
                <AssetImage
                  src={dining.secondaryImages?.[1] || MEDIA_ASSETS.dining.cocktail}
                  alt={dining.secondaryImageAssets?.[1]?.altText || 'Botanical apéritif at the Conservatory Bar'}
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

          {gallery.length ? (
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gallery.map((item, index) => (
                <button
                key={item.id}
                type="button"
                onClick={() => setLightboxIndex(index)}
                className="group relative aspect-[4/3] overflow-hidden rounded-xl border elara-hairline bg-elara-cream text-left shadow-card"
                aria-label={`Open ${item.title} in image viewer`}
              >
                <AssetImage
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.04]"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-elara-dark/80 via-elara-dark/30 to-transparent p-5 text-elara-ivory opacity-95 transition-opacity">
                  <p className="font-ui text-xs font-medium text-elara-gold-light">
                    {item.category}
                  </p>
                  <p className="mt-0.5 font-display text-lg">{item.title}</p>
                </div>
              </button>
              ))}
            </div>
          ) : (
            <p className="mt-8 text-center text-sm text-elara-muted">Property photographs are unavailable right now.</p>
          )}
        </div>
      </section>

      {/* Closing call to action */}
      <section className="elara-section bg-elara-forest text-elara-ivory">
        <div className="elara-container max-w-3xl text-center">
          <h2 className="font-display text-3xl sm:text-5xl font-normal leading-tight">
            Your sanctuary in Salt Lake awaits.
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

