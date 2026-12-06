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

test('createUser transactionally writes the profile and contact uniqueness locks', async (context) => {
  let transaction;
  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    if (command.constructor.name === 'TransactWriteCommand') {
      transaction = command.input.TransactItems;
      return {};
    }
    return { Item: undefined };
  });

  const user = {
    userId: 'new-user',
    normalizedEmail: 'guest@example.test',
    normalizedPhoneNumber: '+919876543210',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  await new DynamoRepository().createUser(user);

  assert.equal(transaction.length, 3);
  assert.deepEqual(transaction.map((item) => item.Put.ConditionExpression), [
    'attribute_not_exists(PK)',
    'attribute_not_exists(PK)',
    'attribute_not_exists(PK)',
  ]);
  assert.equal(transaction[0].Put.Item.PK, 'USER#new-user');
  assert.match(transaction[1].Put.Item.PK, /^UNIQUE#EMAIL#/);
  assert.match(transaction[2].Put.Item.PK, /^UNIQUE#PHONE#/);
});

test('createUser supports a phone-only account without creating an email lock', async (context) => {
  let transaction;
  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    if (command.constructor.name === 'TransactWriteCommand') {
      transaction = command.input.TransactItems;
    }
    return { Item: undefined };
  });

  await new DynamoRepository().createUser({
    userId: 'phone-only-user',
    email: null,
    normalizedEmail: null,
    normalizedPhoneNumber: '+919876543210',
    createdAt: '2026-01-01T00:00:00.000Z',
  });

  assert.equal(transaction.length, 2);
  assert.equal(transaction[0].Put.Item.PK, 'USER#phone-only-user');
  assert.match(transaction[1].Put.Item.PK, /^UNIQUE#PHONE#/);
});

test('adding an email to a phone-only DynamoDB user atomically creates the new contact lock', async (context) => {
  let transaction;
  const user = {
    userId: 'phone-only-user',
    email: null,
    normalizedEmail: null,
    phoneNumber: '+919876543210',
    normalizedPhoneNumber: '+919876543210',
    accountStatus: 'ACTIVE',
  };
  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    if (command.constructor.name === 'TransactWriteCommand') {
      transaction = command.input.TransactItems;
      return {};
    }
    return { Item: user };
  });

  await new DynamoRepository().consumeContactChange({
    userId: user.userId,
    purpose: 'change-email',
    channel: 'email',
    challengeId: 'challenge-id',
    otpHash: 'otp-hmac',
    nowEpoch: 1_800_000_000,
    maxAttempts: 5,
    contactType: 'email',
    value: 'guest@example.test',
    normalizedValue: 'guest@example.test',
    accountStatus: 'ACTIVE',
  });

  assert.deepEqual(transaction.map((item) => Object.keys(item)[0]), ['Put', 'Update', 'Update']);
  assert.match(transaction[0].Put.Item.PK, /^UNIQUE#EMAIL#/);
  assert.equal(transaction[1].Update.ExpressionAttributeNames['#ttl'], 'ttl');
  assert.match(transaction[1].Update.UpdateExpression, /#ttl = :now/);
});

test('createUser reports the winning unique contact after a concurrent transaction conflict', async (context) => {
  let transactionAttempted = false;
  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    if (command.constructor.name === 'TransactWriteCommand') {
      transactionAttempted = true;
      const error = new Error('Conditional transaction conflict');
      error.name = 'TransactionCanceledException';
      throw error;
    }
    const key = command.input.Key;
    if (transactionAttempted && key.PK.startsWith('UNIQUE#EMAIL#')) {
      return { Item: { userId: 'winning-user' } };
    }
    if (transactionAttempted && key.PK === 'USER#winning-user') {
      return { Item: { userId: 'winning-user', normalizedEmail: 'guest@example.test' } };
    }
    return { Item: undefined };
  });

  await assert.rejects(
    new DynamoRepository().createUser({
      userId: 'losing-user',
      normalizedEmail: 'guest@example.test',
      normalizedPhoneNumber: '+919876543210',
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
    (error) => error.code === 'EMAIL_ALREADY_REGISTERED'
  );
});

test('session records do not share the guest-booking GSI partition', async (context) => {
  let item;
  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    item = command.input.Item;
    return {};
  });

  await new DynamoRepository().createSession({
    sessionId: 'session-id',
    userId: 'guest-id',
    tokenHash: 'opaque-token-hash',
    createdAt: '2026-01-01T00:00:00.000Z',
    expiresAtEpoch: 1767225600,
  });

  assert.equal(item.PK, 'SESSION#opaque-token-hash');
  assert.equal(item.GSI1PK, undefined);
  assert.equal(item.GSI1SK, undefined);
});

test('test OTP challenges are conditionally stored in the shared DynamoDB table', async (context) => {
  let command;
  context.mock.method(dynamoDocumentClient, 'send', async (request) => {
    command = request;
    return {};
  });

  const challenge = {
    phoneHash: 'a'.repeat(64),
    challengeId: 'challenge-1',
    otpHash: 'b'.repeat(64),
    encryptedOtp: 'opaque-ciphertext',
    issuedAtEpoch: 1800000000,
    lastSentAtEpoch: 1800000000,
    expiresAtEpoch: 1800000300,
    attempts: 0,
  };
  await new DynamoRepository().putTestOtpChallenge(challenge, {
    nowEpoch: challenge.issuedAtEpoch,
  });

  assert.equal(command.constructor.name, 'PutCommand');
  assert.equal(command.input.Item.PK, `TESTOTP#${challenge.phoneHash}`);
  assert.equal(command.input.Item.SK, 'CHALLENGE');
  assert.equal(command.input.Item.ttl, challenge.expiresAtEpoch);
  assert.equal(command.input.Item.encryptedOtp, 'opaque-ciphertext');
  assert.match(command.input.ConditionExpression, /attribute_not_exists\(PK\)/);
});

test('test OTP resend and verification updates are conditional and consume encrypted code', async (context) => {
  const requests = [];
  context.mock.method(dynamoDocumentClient, 'send', async (request) => {
    requests.push(request);
    return { Attributes: { challengeId: 'challenge-1', attempts: 0 } };
  });

  const repository = new DynamoRepository();
  await repository.reserveTestOtpResend({
    phoneHash: 'a'.repeat(64),
    challengeId: 'challenge-1',
    nowEpoch: 1800000060,
    cooldownSeconds: 60,
    maxAttempts: 5,
  });
  await repository.consumeTestOtpChallenge({
    phoneHash: 'a'.repeat(64),
    challengeId: 'challenge-1',
    otpHash: 'b'.repeat(64),
    nowEpoch: 1800000060,
    maxAttempts: 5,
  });

  assert.match(requests[0].input.ConditionExpression, /lastSentAtEpoch <= :cutoff/);
  assert.match(requests[0].input.ConditionExpression, /attribute_not_exists\(verifiedAt\)/);
  assert.match(requests[1].input.UpdateExpression, /REMOVE encryptedOtp/);
  assert.match(requests[1].input.ConditionExpression, /otpHash = :otpHash/);
  assert.equal(requests[1].input.ExpressionAttributeNames['#ttl'], 'ttl');
  assert.match(requests[1].input.UpdateExpression, /#ttl = :now/);
});

test('DynamoDB auth OTP consumption aliases reserved TTL in the challenge update', async (context) => {
  let transaction;
  const user = { userId: 'guest-id' };
  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    if (command.constructor.name === 'TransactWriteCommand') {
      transaction = command.input.TransactItems;
      return {};
    }
    return { Item: user };
  });

  await new DynamoRepository().consumeOtpChallenge({
    userId: user.userId,
    purpose: 'verify-email',
    channel: 'email',
    challengeId: 'challenge-1',
    otpHash: 'opaque-hash',
    nowEpoch: 1_800_000_000,
    maxAttempts: 5,
  });

  const challengeUpdate = transaction[0].Update;
  assert.equal(challengeUpdate.ExpressionAttributeNames['#ttl'], 'ttl');
  assert.match(challengeUpdate.UpdateExpression, /#ttl = :ttl/);
});

test('DynamoDB admin promotion is conditional on account verification and a password hash', async (context) => {
  let command;
  context.mock.method(dynamoDocumentClient, 'send', async (request) => {
    command = request;
    return { Attributes: { userId: 'guest-id', role: 'ADMIN', authVersion: 1 } };
  });

  const updated = await new DynamoRepository().setUserRole('guest-id', 'ADMIN', 'GUEST');
  assert.equal(updated.role, 'ADMIN');
  assert.match(command.input.ConditionExpression, /accountStatus = :active/);
  assert.match(command.input.ConditionExpression, /emailVerified = :verified/);
  assert.match(command.input.ConditionExpression, /attribute_type\(passwordHash, :stringType\)/);
  assert.match(command.input.UpdateExpression, /authVersion = if_not_exists/);
});
