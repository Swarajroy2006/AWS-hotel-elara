import httpClient from './httpClient.js';
import { ROOMS_FIXTURE } from '../../constants/temporaryFixtures.js';

const USE_LIVE_API = import.meta.env.VITE_ENABLE_API === 'true';

/**
 * Room catalog service.
 * Phase 1: returns structured temporary fixtures while mirroring the async
 * contract expected from GET /api/rooms and GET /api/rooms/:roomId in Phase 2.
 */
export async function getRooms(filters = {}) {
  if (USE_LIVE_API) {
    const response = await httpClient.get('/rooms', { params: filters });
    return response.data;
  }

  let items = [...ROOMS_FIXTURE];

  if (filters.category && filters.category !== 'All Suites & Rooms') {
    items = items.filter((room) => room.category === filters.category);
  }
  if (filters.guests) {
    const minGuests = Number(filters.guests);
    if (!Number.isNaN(minGuests) && minGuests > 0) {
      items = items.filter((room) => room.maxOccupancy >= minGuests);
    }
  }
  if (filters.bedType && filters.bedType !== 'All Bed Types') {
    items = items.filter((room) => room.bedType === filters.bedType);
  }
  if (filters.maxPrice) {
    const cap = Number(filters.maxPrice);
    if (!Number.isNaN(cap) && cap > 0) {
      items = items.filter((room) => room.pricePerNight <= cap);
    }
  }
  if (Array.isArray(filters.amenities) && filters.amenities.length > 0) {
    items = items.filter((room) =>
      filters.amenities.every((amenity) => room.amenities.includes(amenity))
    );
  }
  if (filters.sortBy === 'price-asc') {
    items.sort((a, b) => a.pricePerNight - b.pricePerNight);
  } else if (filters.sortBy === 'price-desc') {
    items.sort((a, b) => b.pricePerNight - a.pricePerNight);
  } else if (filters.sortBy === 'size-desc') {
    items.sort((a, b) => b.roomSizeSqFt - a.roomSizeSqFt);
  }

  return {
    rooms: items,
    source: 'temporary-fixtures',
  };
}

export async function getFeaturedRooms() {
  const { rooms, source } = await getRooms();
  return {
    rooms: rooms.filter((room) => room.featured),
    source,
  };
}

export async function getRoomById(roomId) {
  if (USE_LIVE_API) {
    const response = await httpClient.get(`/rooms/${encodeURIComponent(roomId)}`);
    return response.data;
  }

  const room = ROOMS_FIXTURE.find((item) => item.roomId === roomId) || null;
  return {
    room,
    source: 'temporary-fixtures',
  };
}

