import { useEffect, useState } from 'react';
import { getFacilities } from '../../services/api/hotelService.js';
import { ROUTES } from '../../constants/routes.js';
import FacilityCard from '../../components/common/FacilityCard.jsx';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import Button from '../../components/common/Button.jsx';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';

/**
 * Facilities Page (/facilities) presenting all 8 sanctuary amenities
 * using reusable FacilityCard components.
 */
function FacilitiesPage() {
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadFacilities = () => {
    setLoading(true);
    setError('');
    getFacilities()
      .then((res) => {
        setFacilities(res.facilities);
      })
      .catch(() => {
        setError('Facilities could not be loaded. Please try again.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadFacilities();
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
            <LoadingSkeleton rows={4} label="Loading facilities…" />
          ) : error ? (
            <ErrorState message={error} onRetry={loadFacilities} />
          ) : facilities.length === 0 ? (
            <EmptyState
              title="No facilities available"
              message="Facility details are currently unavailable. Explore our rooms or contact our concierge."
              action={
                <Button to={ROUTES.ROOMS} variant="outline" size="sm">
                  Explore Suites
                </Button>
              }
            />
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
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-elara-dark p-8 text-elara-ivory shadow-float sm:p-12 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="font-ui text-sm font-medium text-elara-gold-light">Bespoke arrangements</p>
              <h2 className="mt-2 font-display text-3xl text-elara-ivory">
                Reserve private spa rituals or atelier gatherings.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-elara-ivory/80">
                Our concierge team arranges private twilight pool access, leadership retreat catering, and tailored wellness schedules prior to your arrival.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button to={ROUTES.CONTACT} variant="gold" size="md">
                Inquire with concierge
              </Button>
              <Button to={ROUTES.ROOMS} variant="outline-light" size="md">
                Explore suites
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default FacilitiesPage;

