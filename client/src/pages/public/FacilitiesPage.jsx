import { useEffect, useState } from 'react';
import { getFacilities } from '../../services/api/hotelService.js';
import { ROUTES } from '../../constants/routes.js';
import FacilityCard from '../../components/common/FacilityCard.jsx';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import Button from '../../components/common/Button.jsx';

/**
 * Facilities Page (/facilities) presenting all 8 sanctuary amenities
 * using reusable FacilityCard components.
 */
function FacilitiesPage() {
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getFacilities()
      .then((res) => {
        if (!active) return;
        setFacilities(res.facilities);
      })
      .catch(() => {
        if (active) setError('Facilities could not be loaded. Please try again later.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="pt-28 pb-20 sm:pt-32">
      <section className="border-b elara-hairline pb-12">
        <div className="elara-container">
          <SectionHeader
            eyebrow="Facilities & Experiences"
            title="Spaces shaped around unhurried wellbeing."
            description="Every amenity at Hotel Elara is reserved with resident quietness in mind—whether swimming laps at dawn, unwinding in cedar steam, or gathering in our sunlit boardroom."
          />
        </div>
      </section>

      <section className="pt-12">
        <div className="elara-container">
          {loading ? (
            <div role="status" aria-label="Loading facilities" className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} aria-hidden="true" className="h-96 animate-pulse rounded-sm bg-elara-cream" />
              ))}
            </div>
          ) : error ? (
            <p role="alert" className="rounded-sm border border-red-300 bg-red-50 p-5 text-sm text-red-900">
              {error}
            </p>
          ) : facilities.length === 0 ? (
            <p className="py-10 text-center text-sm text-elara-muted">No facilities are available right now.</p>
          ) : (
            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              {facilities.map((facility) => (
                <FacilityCard key={facility.id} facility={facility} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="mt-20">
        <div className="elara-container">
          <div className="flex flex-col items-start justify-between gap-6 rounded-sm bg-elara-dark p-8 text-elara-ivory sm:p-12 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="elara-eyebrow">Bespoke Arrangements</p>
              <h2 className="mt-2 font-display text-3xl text-elara-ivory">
                Reserve private spa rituals or atelier gatherings.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-elara-ivory/80">
                Our concierge team arranges private twilight pool access, leadership retreat catering, and tailored wellness schedules prior to your arrival.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button to={ROUTES.CONTACT} variant="gold" size="md">
                Inquire With Concierge
              </Button>
              <Button to={ROUTES.ROOMS} variant="outline-light" size="md">
                Explore Suites
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default FacilitiesPage;

