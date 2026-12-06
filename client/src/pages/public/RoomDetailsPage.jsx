import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BedDouble,
  Check,
  Compass,
  Expand,
  Layers,
  Maximize2,
  Users,
} from 'lucide-react';
import { ROUTES } from '../../constants/routes.js';
import { getRoomById } from '../../services/api/roomsService.js';
import { formatGuestCount } from '../../utils/formatters.js';
import BookingSearchBar from '../../components/booking/BookingSearchBar.jsx';
import Button from '../../components/common/Button.jsx';
import LightboxModal from '../../components/common/LightboxModal.jsx';
import AssetImage from '../../components/common/AssetImage.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';

/**
 * Room Details Page (/rooms/:roomId) with photography-first gallery,
 * full architectural room specifications, amenities, and booking search panel.
 */
function RoomDetailsPage() {
  const { roomId } = useParams();
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState(null);

  const loadRoom = () => {
    setLoading(true);
    setLoadError('');
    setActiveImageIndex(0);

    getRoomById(roomId)
      .then((res) => {
        setRoom(res.room);
      })
      .catch((error) => {
        setLoadError(
          error.response?.data?.error?.message || 'Room details could not be loaded.'
        );
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadRoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  if (loading) {
    return (
      <div className="elara-container pt-36 pb-24">
        <LoadingSkeleton rows={6} label="Loading suite details…" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="elara-container pt-36 pb-24 max-w-xl">
        <ErrorState
          title="Suite Not Found"
          message={loadError || 'The room or suite you requested could not be located in our current collection.'}
          onRetry={loadError ? loadRoom : undefined}
          action={
            <Button to={ROUTES.ROOMS} variant="primary" size="sm">
              Return to Rooms & Suites
            </Button>
          }
        />
      </div>
    );
  }

  const galleryImages = room.gallery?.length ? room.gallery : [room.mainImage];
  const currentImage = galleryImages[activeImageIndex] || room.mainImage;

  const specs = [
    { label: 'Room Size', value: room.roomSizeLabel, icon: Maximize2 },
    { label: 'Max Capacity', value: formatGuestCount(room.maxOccupancy), icon: Users },
    { label: 'Bed Type', value: room.bedType, icon: BedDouble },
    {
      label: 'Number of Beds',
      value: `${room.numberOfBeds} ${room.numberOfBeds === 1 ? 'Bed' : 'Beds'}`,
      icon: Layers,
    },
    { label: 'Orientation', value: room.view, icon: Compass },
    { label: 'Location', value: room.floor, icon: Expand },
  ];

  return (
    <div className="pt-28 pb-20 sm:pt-32">
      <div className="elara-container">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6">
          <Link
            to={ROUTES.ROOMS}
            className="inline-flex items-center gap-2 font-ui text-xs uppercase tracking-[0.15em] text-elara-forest hover:text-elara-gold transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Rooms & Suites
          </Link>
        </nav>

        {/* Photography-first Gallery */}
        <section aria-label="Room photography">
          <div className="relative overflow-hidden rounded-sm border elara-hairline bg-elara-cream aspect-[16/10] lg:aspect-[21/10]">
            <AssetImage
              src={currentImage}
              alt={`${room.name} — view ${activeImageIndex + 1}`}
              loading="eager"
              fetchPriority="high"
              className="h-full w-full object-cover"
            />
            <button
              type="button"
              onClick={() => setLightboxIndex(activeImageIndex)}
              aria-label="Expand room photograph"
              className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-sm bg-elara-dark/85 px-4 py-2 font-ui text-xs uppercase tracking-[0.14em] text-elara-ivory backdrop-blur-sm transition hover:bg-elara-dark"
            >
              <Expand className="h-3.5 w-3.5 text-elara-gold-light" aria-hidden="true" />
              View Full Gallery
            </button>
          </div>

          {galleryImages.length > 1 && (
            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6 sm:gap-4">
              {galleryImages.map((src, idx) => (
                <button
                  key={`${src}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  aria-label={`Select room image ${idx + 1}`}
                  aria-pressed={activeImageIndex === idx}
                  className={`overflow-hidden rounded-sm border transition-[border-color,opacity] aspect-[4/3] ${
                    activeImageIndex === idx
                      ? 'border-elara-forest ring-2 ring-elara-gold/70'
                      : 'border-elara-forest/15 opacity-75 hover:opacity-100'
                  }`}
                >
                  <AssetImage
                    src={src}
                    alt={`${room.name} thumbnail ${idx + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Details & Booking Search Panel */}
        <div className="mt-12 grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7 xl:col-span-8 space-y-10">
            <header className="border-b elara-hairline pb-8">
              <p className="elara-eyebrow">{room.category}</p>
              <h1 className="mt-2 font-display text-3xl font-normal leading-tight text-elara-dark sm:text-5xl">
                {room.name}
              </h1>
              <p className="mt-3 font-editorial italic text-2xl text-elara-forest">
                {room.tagline}
              </p>
              <p className="mt-5 text-base leading-relaxed text-elara-charcoal/90 max-w-2xl">
                {room.description}
              </p>
            </header>

            {/* Architectural Specifications */}
            <section aria-labelledby="specs-heading">
              <h2 id="specs-heading" className="font-display text-2xl text-elara-dark">
                Suite Specifications
              </h2>
              <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                {specs.map(({ label, value, icon: Icon }) => (
                  <div
                    key={label}
                    className="rounded-sm border elara-hairline bg-white p-4"
                  >
                    <dt className="flex items-center gap-2 font-ui text-[11px] uppercase tracking-[0.14em] text-elara-muted">
                      <Icon className="h-3.5 w-3.5 text-elara-gold" aria-hidden="true" />
                      {label}
                    </dt>
                    <dd className="mt-1.5 text-sm font-medium text-elara-dark">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Room Features */}
            <section aria-labelledby="features-heading">
              <h2 id="features-heading" className="font-display text-2xl text-elara-dark">
                Included Room Features
              </h2>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {room.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-elara-charcoal"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-elara-forest" aria-hidden="true" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Amenities Chips */}
            <section aria-labelledby="amenities-heading">
              <h2 id="amenities-heading" className="font-display text-2xl text-elara-dark">
                Signature Amenities
              </h2>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {room.amenities.map((amenity) => (
                  <span
                    key={amenity}
                    className="rounded-sm border border-elara-forest/15 bg-elara-cream/70 px-4 py-2 font-ui text-xs uppercase tracking-[0.12em] text-elara-dark"
                  >
                    {amenity}
                  </span>
                ))}
              </div>
            </section>
          </div>

          {/* Right Sticky Booking Panel */}
          <div className="lg:col-span-5 xl:col-span-4">
            <div className="lg:sticky lg:top-28">
              <BookingSearchBar mode="detail" room={room} />
            </div>
          </div>
        </div>
      </div>

      <LightboxModal
        images={galleryImages.map((src, idx) => ({
          image: src,
          title: room.name,
          category: `View ${idx + 1} of ${galleryImages.length}`,
        }))}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onSelectIndex={setLightboxIndex}
      />
    </div>
  );
}

export default RoomDetailsPage;

