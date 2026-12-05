/**
 * Paths for locally shipped hotel editorial imagery. Uploaded room photos use
 * short-lived URLs returned by the Express API.
 */
const IMAGE_BASE = import.meta.env.VITE_ASSET_BASE_URL || '/images';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const USE_S3_ASSETS = import.meta.env.VITE_USE_S3_ASSETS === 'true';
const ASSET_VERSION = import.meta.env.VITE_S3_PUBLIC_ASSET_VERSION || 'v1';

function image(category, filename) {
  if (!USE_S3_ASSETS) return `${IMAGE_BASE}/${filename}`;
  return `${API_BASE}/assets/public/${category}/${encodeURIComponent(ASSET_VERSION)}/${encodeURIComponent(filename)}`;
}

export const MEDIA_ASSETS = {
  heroSanctuary: image('hotel', 'hero-sanctuary.jpg'),
  aboutArchitecture: image('hotel', 'about-architecture.jpg'),
  rooms: {
    elaraSuite: image('rooms', 'room-elara-suite.jpg'),
    elaraSuiteBath: image('rooms', 'room-elara-suite-2.jpg'),
    elaraSuiteTerrace: image('rooms', 'room-elara-suite-3.jpg'),
    forestTerrace: image('rooms', 'room-forest-terrace.jpg'),
    botanicalKing: image('rooms', 'room-botanical-king.jpg'),
    gardenPavilion: image('rooms', 'room-garden-pavilion.jpg'),
    skylinePenthouse: image('rooms', 'room-skyline-penthouse.jpg'),
    courtyardDouble: image('rooms', 'room-courtyard-double.jpg'),
  },
  facilities: {
    pool: image('facilities', 'facility-pool.jpg'),
    spa: image('facilities', 'facility-spa.jpg'),
    garden: image('facilities', 'facility-garden.jpg'),
    fitness: image('facilities', 'facility-fitness.jpg'),
    conference: image('facilities', 'facility-conference.jpg'),
  },
  dining: {
    interior: image('restaurant', 'dining-interior.jpg'),
    dishOne: image('restaurant', 'dining-dish-1.jpg'),
    dishTwo: image('restaurant', 'dining-dish-2.jpg'),
    cocktail: image('restaurant', 'dining-cocktail.jpg'),
  },
};

