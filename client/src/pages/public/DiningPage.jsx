import { useEffect, useState } from 'react';
import { ClockIcon, ForkKnifeIcon } from '@phosphor-icons/react';
import { ROUTES } from '../../constants/routes.js';
import { getDiningOverview } from '../../services/api/hotelService.js';
import { formatCurrency } from '../../utils/formatters.js';
import SectionHeader from '../../components/common/SectionHeader.jsx';
import Button from '../../components/common/Button.jsx';
import AssetImage from '../../components/common/AssetImage.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';

/**
 * Dining Page (/dining) presenting Veranda at Hotel Elara,
 * seasonal coastal cuisine, food photography, category filters, menu cards, and hours.
 */
function DiningPage() {
  const [dining, setDining] = useState(null);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const loadDining = () => {
    setError('');
    getDiningOverview()
      .then((response) => {
        if (!response?.dining) {
          setDining(null);
          setError('Dining information is not available yet. Please try again later.');
          return;
        }
        setDining(response.dining);
      })
      .catch((requestError) => {
        if (requestError?.response?.status === 404) {
          setDining(null);
          setError('Dining information is not available yet. Please try again later.');
          return;
        }
        setError('Dining information could not be loaded. Please try again.');
      });
  };

  useEffect(() => {
    loadDining();
  }, []);

  if (!dining) {
    return (
      <div className="elara-container pt-36 pb-24">
        {error ? (
          <ErrorState message={error} onRetry={loadDining} />
        ) : (
          <LoadingSkeleton rows={5} label="Loading dining overview…" />
        )}
      </div>
    );
  }

  const visibleItems =
    selectedCategory === 'All'
    ? dining.menuItems || []
    : (dining.menuItems || []).filter((item) => item.category === selectedCategory);

  return (
    <div className="pt-24 pb-16 sm:pt-28 sm:pb-20">
      {/* Restaurant Introduction */}
      <section className="border-b elara-hairline pb-10 sm:pb-14">
        <div className="elara-container grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-6 lg:col-span-6">
            <SectionHeader
              eyebrow="Dining & Conservatory"
              title={dining.restaurantName}
              description={dining.chefNote}
            />
            <div className="rounded-xl border elara-hairline bg-white p-5 shadow-card">
              <p className="font-ui text-xs font-medium text-elara-gold">
                Culinary philosophy
              </p>
              <p className="mt-1.5 font-medium text-elara-dark">{dining.cuisine}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button to={ROUTES.CONTACT} variant="primary" size="md" className="w-full sm:w-auto">
                Request table inquiry
              </Button>
              <Button to={ROUTES.ROOMS} variant="outline" size="md" className="w-full sm:w-auto">
                View suites
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:col-span-6 sm:grid-cols-12">
            <div className="overflow-hidden rounded-xl border elara-hairline aspect-[4/3] bg-elara-cream shadow-card sm:col-span-7 sm:aspect-[4/5]">
              {dining.heroImage ? (
                <AssetImage
                  src={dining.heroImage}
                  alt={dining.heroImageAsset?.altText || `Dining room at ${dining.restaurantName}`}
                  fallbackSrc={null}
                  loading="eager"
                  fetchPriority="high"
                  className="h-full w-full object-cover"
                />
              ) : (
                <p className="flex h-full items-center justify-center px-4 text-center text-sm text-elara-muted">
                  Restaurant photo not added
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4 sm:col-span-5 sm:grid-cols-1">
              <div className="overflow-hidden rounded-xl border elara-hairline aspect-[4/3] bg-elara-cream shadow-card sm:aspect-square">
                {dining.secondaryImages?.[0] ? (
                  <AssetImage
                    src={dining.secondaryImages[0]}
                    alt={dining.secondaryImageAssets?.[0]?.altText || `Dining at ${dining.restaurantName}`}
                    fallbackSrc={null}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <p className="flex h-full items-center justify-center px-3 text-center text-xs text-elara-muted">
                    Gallery photo not added
                  </p>
                )}
              </div>
              <div className="overflow-hidden rounded-xl border elara-hairline aspect-[4/3] bg-elara-cream shadow-card sm:aspect-square">
                {dining.secondaryImages?.[1] ? (
                  <AssetImage
                    src={dining.secondaryImages[1]}
                    alt={dining.secondaryImageAssets?.[1]?.altText || `Dining at ${dining.restaurantName}`}
                    fallbackSrc={null}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <p className="flex h-full items-center justify-center px-3 text-center text-xs text-elara-muted">
                    Gallery photo not added
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Opening Hours */}
      <section className="bg-elara-dark py-10 text-elara-ivory sm:py-12">
        <div className="elara-container">
          <div className="mb-6 flex items-center gap-2.5">
            <ClockIcon className="h-4 w-4 text-elara-gold" aria-hidden="true" />
            <h2 className="font-ui text-sm font-medium text-elara-gold-light">
              Service hours
            </h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {dining.openingHours.map((slot) => (
              <div
                key={slot.service}
                className="border-l border-elara-gold/40 pl-4"
              >
                <p className="font-display text-lg text-elara-ivory">{slot.service}</p>
                <p className="mt-1 font-ui text-xs text-elara-ivory/75">
                  {slot.hours}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Menu Categories & Cards */}
      <section className="pt-12 sm:pt-16">
        <div className="elara-container">
          <div className="flex flex-col justify-between gap-6 border-b elara-hairline pb-8 md:flex-row md:items-end">
            <div>
              <p className="elara-eyebrow">Seasonal selections</p>
              <h2 className="mt-1.5 font-display text-3xl text-elara-dark sm:text-4xl">
                Sample Hearth &amp; Cellar menu
              </h2>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Menu categories">
              {dining.categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={selectedCategory === cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg border px-4 py-2 font-ui text-xs font-medium transition-colors ${
                    selectedCategory === cat
                      ? 'border-elara-forest bg-elara-forest text-elara-ivory'
                      : 'border-elara-forest/20 bg-white text-elara-charcoal hover:border-elara-forest/45'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid gap-4 md:mt-10 md:grid-cols-2 md:gap-6">
            {visibleItems.length ? visibleItems.map((item) => (
              <article
                key={item.id}
                className="flex flex-col sm:flex-row overflow-hidden rounded-xl border elara-hairline bg-white shadow-card"
              >
                <div className="sm:w-44 shrink-0 aspect-[16/10] sm:aspect-auto bg-elara-cream">
                  {item.image ? (
                    <AssetImage
                      src={item.image}
                      alt={item.imageAsset?.altText || item.name}
                      fallbackSrc={null}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <p className="flex h-full items-center justify-center px-4 text-center text-xs text-elara-muted">
                      Menu photo not added
                    </p>
                  )}
                </div>
                <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 font-ui text-xs font-medium text-elara-gold">
                        <ForkKnifeIcon className="h-3 w-3" aria-hidden="true" />
                        {item.category}
                      </span>
                      <span className="font-display text-lg text-elara-forest">
                        {formatCurrency(item.price)}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-xl text-elara-dark">{item.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-elara-muted">
                      {item.description}
                    </p>
                  </div>
                  <p className="mt-4 font-ui text-xs text-elara-muted">
                    {item.dietary}
                  </p>
                </div>
              </article>
            )) : (
              <p className="text-sm text-elara-muted">No menu items are available in this category right now.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default DiningPage;

