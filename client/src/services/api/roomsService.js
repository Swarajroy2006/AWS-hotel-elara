import { configuredDataSource, DATA_SOURCES } from './dataSource.js';
import { mockRoomApi } from './mockApi.js';
import { request } from './request.js';

const roomDataSource = configuredDataSource(
  'VITE_ROOM_DATA_SOURCE',
  import.meta.env.DEV && import.meta.env.VITE_USE_FIXTURES === 'true'
    ? DATA_SOURCES.FIXTURES
    : DATA_SOURCES.API,
);

const roomApi = roomDataSource === DATA_SOURCES.FIXTURES ? mockRoomApi : {
  list: (filters) => request({ method: 'get', url: '/rooms', params: filters }).then((data) => ({ ...data, source: DATA_SOURCES.API })),
  get: (roomId) => request({ method: 'get', url: `/rooms/${encodeURIComponent(roomId)}` }).then((data) => ({ ...data, source: DATA_SOURCES.API })),
};

export async function getRooms(filters = {}) {
  return roomApi.list(filters);
}

export async function getFeaturedRooms() {
  const { rooms, source } = await getRooms();
  return { rooms: rooms.filter((room) => room.featured), source };
}

export async function getRoomById(roomId) {
  return roomApi.get(roomId);
}
