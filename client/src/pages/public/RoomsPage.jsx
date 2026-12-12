import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontalIcon, XIcon } from '@phosphor-icons/react';
import {
  ALL_ROOM_AMENITIES,
  BED_TYPES,
  ROOM_CATEGORIES,
} from '../../constants/roomCatalog.js';
import { getRooms } from '../../services/api/roomsService.js';
import { useBookingSearch } from '../../context/BookingSearchContext.jsx';
import { ROOM_PRICE_FILTER } from '../../constants/currency.js';
import { formatCurrency, formatDateDDMMYYYY } from '../../utils/formatters.js';
import RoomCard from '../../components/rooms/RoomCard.jsx';
import Button from '../../components/common/Button.jsx';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';

/**
 * Public Room Catalog (/rooms) with category, price, capacity, bed type,
 * Filters and stay availability are loaded from the Express rooms API.
 */
function RoomsPage() {
  const [searchParams] = useSearchParams();
  const { searchCriteria, updateSearchCriteria } = useBookingSearch();

  const initialCategory = searchParams.get('category') || searchCriteria.preferredCategory || 'All Suites & Rooms';
  const initialGuests = searchParams.get('guests') || '';

  const [category, setCategory] = useState(initialCategory);
  const [maxPrice, setMaxPrice] = useState(ROOM_PRICE_FILTER.max);
  const [guests, setGuests] = useState(initialGuests);
  const [bedType, setBedType] = useState('All Bed Types');
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('featured');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const paramCheckIn = searchParams.get('checkIn');
    const paramCheckOut = searchParams.get('checkOut');
    const paramGuests = searchParams.get('guests');
    if (paramCheckIn || paramCheckOut || paramGuests) {
      updateSearchCriteria({
        ...(paramCheckIn ? { checkIn: paramCheckIn } : {}),
        ...(paramCheckOut ? { checkOut: paramCheckOut } : {}),
        ...(paramGuests ? { adults: Number(paramGuests) } : {}),
      });
    }
    // Run once on initial URL parameter read
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    getRooms({
      category,
      maxPrice,
      ...(guests ? { guests } : {}),
      bedType,
      amenities: selectedAmenities,
      sortBy,
      checkIn: searchCriteria.checkIn,
      checkOut: searchCriteria.checkOut,
    })
      .then((res) => {
        if (!active) return;
        setRooms(res.rooms);
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to load room collection. Please try again shortly.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    category,
    maxPrice,
    guests,
    bedType,
    selectedAmenities,
    sortBy,
    searchCriteria.checkIn,
    searchCriteria.checkOut,
    reloadTick,
  ]);

  const toggleAmenity = (amenity) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((item) => item !== amenity) : [...prev, amenity]
    );
  };

  const resetFilters = () => {
    setCategory('All Suites & Rooms');
    setMaxPrice(ROOM_PRICE_FILTER.max);
    setGuests('');
    setBedType('All Bed Types');
    setSelectedAmenities([]);
    setSortBy('featured');
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (category !== 'All Suites & Rooms') count += 1;
    if (maxPrice < ROOM_PRICE_FILTER.max) count += 1;
    if (guests) count += 1;
    if (bedType !== 'All Bed Types') count += 1;
    count += selectedAmenities.length;
    return count;
  }, [category, maxPrice, guests, bedType, selectedAmenities]);

  return (
    <div className="pt-24 pb-16 sm:pt-28 sm:pb-20">
      {/* Page Hero Header */}
      <section className="border-b elara-hairline pb-10 sm:pb-12">
        <div className="elara-container">
          <p className="elara-eyebrow">Rooms & Suites</p>
          <div className="mt-3 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <h1 className="font-display text-3xl font-normal leading-tight text-elara-dark sm:text-5xl">
                Quiet residences crafted for restorative stays.
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-elara-muted sm:text-base">
                Filter by suite category, guest capacity, bedding, or private amenities to find the sanctuary suited to your rhythm.
              </p>
            </div>
            <div className="w-full rounded-xl border elara-hairline bg-white px-5 py-3.5 text-xs shadow-card sm:w-fit">
              <p className="font-ui font-medium text-elara-gold">
                Active search window
              </p>
              <p className="mt-1 font-medium text-elara-dark">
                {formatDateDDMMYYYY(searchCriteria.checkIn)} – {formatDateDDMMYYYY(searchCriteria.checkOut)} · {searchCriteria.adults}{' '}
                {searchCriteria.adults === 1 ? 'Guest' : 'Guests'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog & Filters */}
      <section id="catalog" className="pt-10">
        <div className="elara-container">
          {/* Category pills + Sort bar */}
          <div className="flex flex-col gap-4 border-b elara-hairline pb-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Room categories">
              {ROOM_CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                  className={`rounded-lg px-3.5 py-2 font-ui text-xs font-medium transition-colors border ${
                    category === item
                      ? 'bg-elara-forest text-elara-ivory border-elara-forest'
                      : 'bg-white text-elara-charcoal border-elara-forest/15 hover:border-elara-forest/40'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="flex w-full flex-wrap items-center gap-3 self-start lg:w-auto lg:self-auto">
              <button
                type="button"
                aria-expanded={mobileFiltersOpen}
                aria-controls="rooms-filter-panel"
                onClick={() => setMobileFiltersOpen((open) => !open)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-elara-forest/25 bg-white px-4 py-2 font-ui text-xs font-medium text-elara-dark lg:hidden"
              >
                <SlidersHorizontalIcon className="h-3.5 w-3.5 text-elara-gold" aria-hidden="true" />
                Filters {activeFilterCount > 0 && `(${activeFilterCount})`}
              </button>

              <label htmlFor="sort-rooms" className="sr-only">
                Sort rooms
              </label>
              <select
                id="sort-rooms"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2 font-ui text-xs font-medium text-elara-dark sm:flex-none"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="size-desc">Room Size: Largest</option>
              </select>
            </div>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            {/* Sidebar Filters */}
            <aside
              id="rooms-filter-panel"
              aria-label="Room filters"
              className={`h-fit space-y-6 rounded-xl border elara-hairline bg-white p-4 shadow-card sm:p-6 lg:col-span-3 ${
                mobileFiltersOpen ? 'block' : 'hidden lg:block'
              }`}
            >
              <div className="flex items-center justify-between border-b elara-hairline pb-4">
                <h2 className="font-display text-xl text-elara-dark">Refine stay</h2>
                <div className="flex items-center gap-2">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="font-ui text-xs font-medium text-elara-forest hover:underline"
                    >
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(false)}
                    aria-label="Close filters"
                    className="lg:hidden p-1 text-elara-muted"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Price Range */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="price-cap"
                    className="font-ui text-xs font-medium text-elara-muted"
                  >
                    Max nightly rate
                  </label>
                  <span className="font-ui text-xs font-semibold text-elara-forest">
                    {formatCurrency(maxPrice)}
                  </span>
                </div>
                <input
                  id="price-cap"
                  type="range"
                  min={ROOM_PRICE_FILTER.min}
                  max={ROOM_PRICE_FILTER.max}
                  step={ROOM_PRICE_FILTER.step}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                  className="mt-3 w-full accent-elara-forest"
                />
                <div className="mt-1 flex justify-between text-[11px] text-elara-muted">
                  <span>{formatCurrency(ROOM_PRICE_FILTER.min)}</span>
                  <span>{formatCurrency(ROOM_PRICE_FILTER.max)}</span>
                </div>
              </div>

              {/* Guest Capacity */}
              <div>
                <label
                  htmlFor="filter-capacity"
                  className="block font-ui text-xs font-medium text-elara-muted mb-2"
                >
                  Minimum guests
                </label>
                <select
                  id="filter-capacity"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  className="w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2 text-sm text-elara-dark"
                >
                  <option value="">Any Capacity</option>
                  <option value="2">2+ Guests</option>
                  <option value="3">3+ Guests</option>
                  <option value="4">4 Guests</option>
                </select>
              </div>

              {/* Bed Type */}
              <div>
                <label
                  htmlFor="filter-bed"
                  className="block font-ui text-xs font-medium text-elara-muted mb-2"
                >
                  Bed configuration
                </label>
                <select
                  id="filter-bed"
                  value={bedType}
                  onChange={(e) => setBedType(e.target.value)}
                  className="w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2 text-sm text-elara-dark"
                >
                  {BED_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {/* Amenities */}
              <div>
                <p className="font-ui text-xs font-medium text-elara-muted mb-3">
                  Amenities
                </p>
                <div className="space-y-2">
                  {ALL_ROOM_AMENITIES.map((amenity) => {
                    const checked = selectedAmenities.includes(amenity);
                    return (
                      <label
                        key={amenity}
                        className="flex cursor-pointer items-center gap-2.5 text-sm text-elara-charcoal"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAmenity(amenity)}
                          className="h-4 w-4 rounded-sm border-elara-forest/30 accent-elara-forest"
                        />
                        <span>{amenity}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Room Results Grid */}
            <div className="lg:col-span-9">
              <div className="mb-5 flex items-center justify-between">
                <p role="status" aria-live="polite" className="font-ui text-xs font-medium text-elara-muted">
                  {loading
                    ? 'Loading suites…'
                    : `Showing ${rooms.length} ${rooms.length === 1 ? 'residence' : 'residences'}`}
                </p>
              </div>

              {loading && <LoadingSkeleton rows={4} label="Loading suites…" />}

              {error && (
                <ErrorState
                  message={error}
                  onRetry={() => setReloadTick((tick) => tick + 1)}
                />
              )}

              {!loading && !error && rooms.length === 0 && (
                <EmptyState
                  title="No suites match your current filters"
                  message="Adjust your maximum rate, capacity, or amenity selections to view additional accommodations."
                  action={
                    <Button onClick={resetFilters} variant="primary" size="md">
                      Clear All Filters
                    </Button>
                  }
                />
              )}

              {!loading && !error && rooms.length > 0 && (
                <div className="grid gap-8 md:grid-cols-2">
                  {rooms.map((room) => (
                    <RoomCard key={room.roomId} room={room} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default RoomsPage;

