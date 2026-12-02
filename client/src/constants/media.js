/**
 * Configurable media asset map for Hotel Elara.
 * In Phase 1, resolves to curated local assets under /public/images.
 * In Phase 2, these keys can be seamlessly mapped to Amazon S3 / CloudFront URLs.
 */
const IMAGE_BASE = import.meta.env.VITE_ASSET_BASE_URL || '/images';

export const MEDIA_ASSETS = {
  heroSanctuary: `${IMAGE_BASE}/hero-sanctuary.jpg`,
  aboutArchitecture: `${IMAGE_BASE}/about-architecture.jpg`,
  rooms: {
    elaraSuite: `${IMAGE_BASE}/room-elara-suite.jpg`,
    elaraSuiteBath: `${IMAGE_BASE}/room-elara-suite-2.jpg`,
    elaraSuiteTerrace: `${IMAGE_BASE}/room-elara-suite-3.jpg`,
    forestTerrace: `${IMAGE_BASE}/room-forest-terrace.jpg`,
    botanicalKing: `${IMAGE_BASE}/room-botanical-king.jpg`,
    gardenPavilion: `${IMAGE_BASE}/room-garden-pavilion.jpg`,
    skylinePenthouse: `${IMAGE_BASE}/room-skyline-penthouse.jpg`,
    courtyardDouble: `${IMAGE_BASE}/room-courtyard-double.jpg`,
  },
  facilities: {
    pool: `${IMAGE_BASE}/facility-pool.jpg`,
    spa: `${IMAGE_BASE}/facility-spa.jpg`,
    garden: `${IMAGE_BASE}/facility-garden.jpg`,
    fitness: `${IMAGE_BASE}/facility-fitness.jpg`,
    conference: `${IMAGE_BASE}/facility-conference.jpg`,
  },
  dining: {
    interior: `${IMAGE_BASE}/dining-interior.jpg`,
    dishOne: `${IMAGE_BASE}/dining-dish-1.jpg`,
    dishTwo: `${IMAGE_BASE}/dining-dish-2.jpg`,
    cocktail: `${IMAGE_BASE}/dining-cocktail.jpg`,
  },
};

