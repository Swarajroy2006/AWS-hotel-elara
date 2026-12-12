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

function lexFulfillment(intentName, payload, message = payload.message) {
  return {
    messages: [{ content: message }],
    sessionState: {
      intent: { name: intentName, state: 'Fulfilled', slots: {} },
      dialogAction: { type: 'Close' },
      sessionAttributes: {
        elarynResponse: JSON.stringify(payload),
      },
    },
  };
}

test('chat endpoint forwards authenticated context to Lex and returns Lambda greeting data', async (context) => {
  const calls = [];
  const baseUrl = await startApi(context, async (input) => {
    calls.push(input);
    return lexFulfillment('GreetingIntent', {
      message: 'Welcome to Hotel Elara.',
      authenticated: false,
      turnId: input.turnId,
      suggestions: ['Show me rooms', 'Check room availability'],
    });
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
  assert.deepEqual(body.suggestions, ['Show me rooms', 'Check room availability']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].sessionId, 'elaryn-test-session-001');
  assert.equal(calls[0].text, 'hello');
  assert.equal(calls[0].isAuthenticated, false);
  assert.match(calls[0].turnId, /^[0-9a-f-]{36}$/);
});

test('chat endpoint returns room cards supplied by Lex Lambda fulfillment', async (context) => {
  const baseUrl = await startApi(context, async (input) => lexFulfillment('RoomDiscoveryIntent', {
    message: 'Here are matching active rooms.',
    authenticated: false,
    turnId: input.turnId,
    rooms: [{
      roomId: 'demo-room-101',
      name: 'Courtyard Regular King',
      category: 'Regular',
      bedType: 'King Bed',
      maxOccupancy: 2,
      priceLabel: '₹8,500 per night',
    }],
  }));

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'elaryn-room-session-001',
    message: 'show rooms for two',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.rooms.length, 1);
  assert.equal(body.rooms[0].roomId, 'demo-room-101');
  assert.match(body.message, /matching active rooms/i);
});

test('guest booking management does not expose account data to unauthenticated users', async (context) => {
  const baseUrl = await startApi(context, async (input) => lexFulfillment('BookingManagementIntent', {
    message: 'Please sign in to your Hotel Elara guest account first.',
    authenticated: false,
    requiresLogin: true,
    turnId: input.turnId,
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

test('chat endpoint ignores stale or uncorrelated Lambda session attributes', async (context) => {
  const baseUrl = await startApi(context, async () => ({
    messages: [{ content: 'Please provide your check-in date.' }],
    sessionState: {
      intent: { name: 'RoomAvailabilityIntent', state: 'InProgress', slots: {} },
      dialogAction: { type: 'ElicitSlot' },
      sessionAttributes: {
        elarynResponse: JSON.stringify({
          message: 'A stale booking result must not be returned.',
          turnId: 'previous-turn',
          rooms: [{ roomId: 'stale-room' }],
        }),
      },
    },
  }));

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'elaryn-availability-session-001',
    message: 'check room availability',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.match(body.message, /check-in date/i);
  assert.equal(body.rooms, undefined);
});

test('chat endpoint returns correlated DialogCodeHook validation while Lex intent remains in progress', async (context) => {
  const baseUrl = await startApi(context, async (input) => ({
    messages: [{ content: 'Check-in must be a future date.' }],
    sessionState: {
      intent: { name: 'RoomAvailabilityIntent', state: 'InProgress', slots: { CheckInDate: null } },
      dialogAction: { type: 'ElicitSlot', slotToElicit: 'CheckInDate' },
      sessionAttributes: {
        elarynResponse: JSON.stringify({
          message: 'Check-in must be a future date.',
          intent: 'RoomAvailabilityIntent',
          turnId: input.turnId,
        }),
      },
    },
  }));

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'elaryn-dialog-validation-001',
    message: 'Yesterday',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.intent, 'RoomAvailabilityIntent');
  assert.equal(body.message, 'Check-in must be a future date.');
  assert.equal(body.dateSlot, 'CheckInDate');
});

test('chat endpoint returns date picker metadata for the active date follow-up', async (context) => {
  const baseUrl = await startApi(context, async (input) => lexFulfillment('FallbackIntent', {
    message: 'Please enter your check-out date.',
    intent: 'RoomAvailabilityIntent',
    dateSlot: 'CheckOutDate',
    turnId: input.turnId,
  }));

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'elaryn-date-picker-session',
    message: '2027-01-12',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.dateSlot, 'CheckOutDate');
});

test('chat endpoint keeps the follow-up intent returned by Lambda for a Lex fallback turn', async (context) => {
  const baseUrl = await startApi(context, async (input) => ({
    messages: [{ content: 'Your check-in date is 2026-12-09. What is your check-out date?' }],
    sessionState: {
      intent: { name: 'FallbackIntent', state: 'Fulfilled', slots: {} },
      dialogAction: { type: 'Close' },
      sessionAttributes: {
        elarynResponse: JSON.stringify({
          message: 'Your check-in date is 2026-12-09. What is your check-out date?',
          intent: 'RoomAvailabilityIntent',
          turnId: input.turnId,
        }),
      },
    },
  }));

  const response = await fetch(`${baseUrl}/chatbot/messages`, postOptions({
    sessionId: 'elaryn-date-followup-001',
    message: '09/12/2026',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.intent, 'RoomAvailabilityIntent');
  assert.match(body.message, /check-out date/i);
  assert.equal(body.dateSlot, undefined);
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
