import aboutArchitecture from '../assets/images/about-architecture.jpg';
import background from '../assets/images/background.png';
import diningCocktail from '../assets/images/dining-cocktail.jpg';
import diningDishOne from '../assets/images/dining-dish-1.jpg';
import diningDishTwo from '../assets/images/dining-dish-2.jpg';
import diningInterior from '../assets/images/dining-interior.jpg';
import facilityConference from '../assets/images/facility-conference.jpg';
import facilityFitness from '../assets/images/facility-fitness.jpg';
import facilityGarden from '../assets/images/facility-garden.jpg';
import facilityPool from '../assets/images/facility-pool.jpg';
import facilitySpa from '../assets/images/facility-spa.jpg';
import heroSanctuary from '../assets/images/hero-sanctuary.jpg';
import roomBotanicalKing from '../assets/images/room-botanical-king.jpg';
import roomCourtyardDouble from '../assets/images/room-courtyard-double.jpg';
import roomElaraSuiteBath from '../assets/images/room-elara-suite-2.jpg';
import roomElaraSuiteTerrace from '../assets/images/room-elara-suite-3.jpg';
import roomElaraSuite from '../assets/images/room-elara-suite.jpg';
import roomForestTerrace from '../assets/images/room-forest-terrace.jpg';
import roomGardenPavilion from '../assets/images/room-garden-pavilion.jpg';
import roomSkylinePenthouse from '../assets/images/room-skyline-penthouse.jpg';

/**
 * Locally bundled hotel imagery with optional versioned S3 delivery.
 */
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const IMAGE_BASE = import.meta.env.VITE_ASSET_BASE_URL?.replace(/\/+$/, '');
const USE_S3_ASSETS = import.meta.env.VITE_USE_S3_ASSETS === 'true';
const ASSET_VERSION = import.meta.env.VITE_S3_PUBLIC_ASSET_VERSION || 'v1';

const LOCAL_IMAGES = {
  'about-architecture.jpg': aboutArchitecture,
  'background.png': background,
  'dining-cocktail.jpg': diningCocktail,
  'dining-dish-1.jpg': diningDishOne,
  'dining-dish-2.jpg': diningDishTwo,
  'dining-interior.jpg': diningInterior,
  'facility-conference.jpg': facilityConference,
  'facility-fitness.jpg': facilityFitness,
  'facility-garden.jpg': facilityGarden,
  'facility-pool.jpg': facilityPool,
  'facility-spa.jpg': facilitySpa,
  'hero-sanctuary.jpg': heroSanctuary,
  'room-botanical-king.jpg': roomBotanicalKing,
  'room-courtyard-double.jpg': roomCourtyardDouble,
  'room-elara-suite-2.jpg': roomElaraSuiteBath,
  'room-elara-suite-3.jpg': roomElaraSuiteTerrace,
  'room-elara-suite.jpg': roomElaraSuite,
  'room-forest-terrace.jpg': roomForestTerrace,
  'room-garden-pavilion.jpg': roomGardenPavilion,
  'room-skyline-penthouse.jpg': roomSkylinePenthouse,
};

function categoryForFilename(filename) {
  if (filename.startsWith('room-')) return 'rooms';
  if (filename.startsWith('facility-')) return 'facilities';
  if (filename.startsWith('dining-')) return 'restaurant';
  if (filename === 'hero-sanctuary.jpg' || filename === 'about-architecture.jpg') return 'hotel';
  return 'website';
}

function image(category, filename) {
  if (USE_S3_ASSETS) {
    return `${API_BASE}/assets/public/${category}/${encodeURIComponent(ASSET_VERSION)}/${encodeURIComponent(filename)}`;
  }
  if (IMAGE_BASE && IMAGE_BASE !== '/images') return `${IMAGE_BASE}/${filename}`;
  return LOCAL_IMAGES[filename];
}

export function resolveMediaImage(source) {
  const match = typeof source === 'string' && source.match(/^\/images\/([^/?#]+)$/);
  if (!match || !LOCAL_IMAGES[match[1]]) return source;
  return image(categoryForFilename(match[1]), match[1]);
}

export const MEDIA_ASSETS = {
  homepageBackground: image('website', 'background.png'),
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
