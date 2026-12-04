import test from 'node:test';
import assert from 'node:assert/strict';
import { dynamoDocumentClient } from '../src/config/aws.config.js';
import { DynamoRepository } from '../src/repositories/dynamodb-repository.js';

test('getReservations retries unprocessed keys and combines returned reservations', async (context) => {
  const firstReservation = { PK: 'ROOM#room-1', SK: 'NIGHT#2030-01-01', status: 'ACTIVE' };
  const secondReservation = { PK: 'ROOM#room-1', SK: 'NIGHT#2030-01-02', status: 'ACTIVE' };
  const requests = [];

  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    const request = command.input.RequestItems;
    const tableName = Object.keys(request)[0];
    requests.push(request[tableName]);

    if (requests.length === 1) {
      return {
        Responses: { [tableName]: [firstReservation] },
        UnprocessedKeys: {
          [tableName]: {
            Keys: [request[tableName].Keys[1]],
            ConsistentRead: true,
          },
        },
      };
    }

    return {
      Responses: { [tableName]: [secondReservation] },
      UnprocessedKeys: {},
    };
  });

  const reservations = await new DynamoRepository().getReservations('room-1', [
    '2030-01-01',
    '2030-01-02',
  ]);

  assert.deepEqual(reservations, [firstReservation, secondReservation]);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].Keys.length, 1);
  assert.equal(requests[1].ConsistentRead, true);
});

test('getReservations fails instead of returning partial data after retry exhaustion', async (context) => {
  let calls = 0;

  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    calls += 1;
    const tableName = Object.keys(command.input.RequestItems)[0];
    const keys = command.input.RequestItems[tableName].Keys;
    return {
      Responses: {},
      UnprocessedKeys: {
        [tableName]: { Keys: keys, ConsistentRead: true },
      },
    };
  });

  await assert.rejects(
    new DynamoRepository().getReservations('room-1', ['2030-01-01']),
    /unprocessed room reservation keys/
  );
  assert.equal(calls, 5);
});
