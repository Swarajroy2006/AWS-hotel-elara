import {
  DINING_FIXTURE,
  FACILITIES_FIXTURE,
  GALLERY_FIXTURE,
  ROOMS_FIXTURE,
  TESTIMONIALS_FIXTURE,
} from '../../constants/temporaryFixtures.js';

function filterRooms(filters = {}) {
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
  return rooms;
}

export const mockRoomApi = {
  async list(filters) {
    return { rooms: filterRooms(filters), source: 'fixtures' };
  },
  async get(roomId) {
    return { room: ROOMS_FIXTURE.find((room) => room.roomId === roomId) || null, source: 'fixtures' };
  },
};

export const mockHotelContentApi = {
  async facilities() { return { facilities: FACILITIES_FIXTURE, source: 'fixtures' }; },
  async dining() { return { dining: DINING_FIXTURE, source: 'fixtures' }; },
  async gallery() { return { images: GALLERY_FIXTURE, source: 'fixtures' }; },
  async testimonials() { return { testimonials: TESTIMONIALS_FIXTURE, source: 'fixtures' }; },
};
