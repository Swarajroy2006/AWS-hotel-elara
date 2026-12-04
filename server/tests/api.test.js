import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { MemoryRepository } from '../src/repositories/memory-repository.js';

test('health and public room endpoints return live in-memory repository data', async (context) => {
  const app = createApp({ repository: new MemoryRepository() });
  const server = app.listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');

  const rooms = await fetch(`${baseUrl}/rooms`);
  const roomBody = await rooms.json();
  assert.equal(rooms.status, 200);
  assert.equal(roomBody.rooms.length, 3);

  const invalidFilter = await fetch(`${baseUrl}/rooms?guests=invalid`);
  assert.equal(invalidFilter.status, 400);
  assert.equal((await invalidFilter.json()).error.code, 'VALIDATION_FAILED');

  const session = await fetch(`${baseUrl}/auth/me`);
  assert.equal(session.status, 200);
  assert.equal((await session.json()).authenticated, false);

  const adminEndpoints = [
    ['GET', '/admin/dashboard'],
    ['GET', '/admin/rooms'],
    ['GET', '/admin/rooms/test-room'],
    ['POST', '/admin/rooms'],
    ['PUT', '/admin/rooms/test-room'],
    ['DELETE', '/admin/rooms/test-room'],
    ['PATCH', '/admin/rooms/test-room/status'],
    ['POST', '/admin/rooms/test-room/images'],
    ['DELETE', '/admin/rooms/test-room/images'],
    ['GET', '/admin/bookings'],
    ['PATCH', '/admin/bookings/test-booking/status'],
  ];

  for (const [method, path] of adminEndpoints) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { origin: 'http://localhost:5173' },
    });
    assert.equal(response.status, 401, `${method} ${path} must require authentication`);
    assert.equal((await response.json()).error.code, 'AUTH_REQUIRED');
  }
});
