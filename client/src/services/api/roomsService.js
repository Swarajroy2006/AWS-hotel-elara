import httpClient from './httpClient.js';
import { ROOMS_FIXTURE } from '../../constants/temporaryFixtures.js';

const USE_DEVELOPMENT_FIXTURES =
  import.meta.env.DEV && import.meta.env.VITE_USE_FIXTURES === 'true';

export async function getRooms(filters = {}) {
  if (USE_DEVELOPMENT_FIXTURES) {
    let rooms = [...ROOMS_FIXTURE];
    if (filters.category && filters.category !== 'All Suites & Rooms') {
      rooms = rooms.filter((room) => room.category === filters.category);
    }
    if (filters.guests) rooms = rooms.filter((room) => room.maxOccupancy >= Number(filters.guests));
    if (filters.maxPrice) rooms = rooms.filter((room) => room.pricePerNight <= Number(filters.maxPrice));
    if (filters.bedType && filters.bedType !== 'All Bed Types') {
      rooms = rooms.filter((room) => room.bedType === filters.bedType);
    }
    if (filters.amenities?.length) {
      rooms = rooms.filter((room) => filters.amenities.every((amenity) => room.amenities.includes(amenity)));
    }
    return { rooms, source: 'development-fixtures' };
  }
  const response = await httpClient.get('/rooms', { params: filters });
  return response.data;
}

export async function getFeaturedRooms() {
  const { rooms, source } = await getRooms();
  return { rooms: rooms.filter((room) => room.featured), source };
}

export async function getRoomById(roomId) {
  if (USE_DEVELOPMENT_FIXTURES) {
    return {
      room: ROOMS_FIXTURE.find((item) => item.roomId === roomId) || null,
      source: 'development-fixtures',
    };
  }
  const response = await httpClient.get(`/rooms/${encodeURIComponent(roomId)}`);
  return response.data;
}
