import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import { fetchWithDiagnostics as fetch, startTestServer } from './server-harness.js';

const origin = 'http://localhost:5173';

async function startApi(context, chatbotService) {
  const app = createApp({
    repository: new MemoryRepository(),
    chatbotService,
  });
  const { baseUrl } = await startTestServer(context, app);
  return `${baseUrl}/api`;
}

function postOptions(body) {
  return {
    method: 'POST',
    headers: {
      origin,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  };
}

test('chat endpoint sends user text to Lex and returns the concierge greeting', async (context) => {
  const calls = [];
  const baseUrl = await startApi(context, async (input) => {
    calls.push(input);
    return {
      messages: [{ content: "I'll handle that securely through Hotel Elara's concierge service." }],
      sessionState: {
        intent: { name: 'GreetingIntent', slots: {} },
        dialogAction: { type: 'Close' },
      },
    };
  });

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'elaryn-test-session-001',
    message: 'hello',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.intent, 'GreetingIntent');
  assert.match(body.message, /Welcome to Hotel Elara/);
  assert.deepEqual(calls, [{
    sessionId: 'elaryn-test-session-001',
    text: 'hello',
  }]);
});

test('chat endpoint searches active repository rooms using Lex slots', async (context) => {
  const baseUrl = await startApi(context, async () => ({
    messages: [],
    sessionState: {
      intent: {
        name: 'RoomDiscoveryIntent',
        slots: {
          NumberOfGuests: {
            value: { interpretedValue: '2' },
          },
        },
      },
      dialogAction: { type: 'Close' },
    },
  }));

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'elaryn-room-session-001',
    message: 'show rooms for two',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.ok(Array.isArray(body.rooms));
  assert.ok(body.rooms.length > 0);
  assert.ok(body.rooms.every((room) => room.maxOccupancy >= 2));
  assert.match(body.message, /active rooms/i);
});

test('guest booking management never returns account data without authentication', async (context) => {
  const baseUrl = await startApi(context, async () => ({
    messages: [],
    sessionState: {
      intent: { name: 'BookingManagementIntent', slots: {} },
      dialogAction: { type: 'Close' },
    },
  }));

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'elaryn-bookings-session-001',
    message: 'show my bookings',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.authenticated, false);
  assert.equal(body.requiresLogin, true);
  assert.match(body.message, /sign in/i);
  assert.equal(body.bookings, undefined);
});

test('chat endpoint rejects malformed payloads before calling Lex', async (context) => {
  let calls = 0;
  const baseUrl = await startApi(context, async () => {
    calls += 1;
    return {};
  });

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'x',
    message: ' ',
  }));
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'VALIDATION_FAILED');
  assert.equal(calls, 0);
});
