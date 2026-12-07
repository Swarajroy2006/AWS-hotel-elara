import test from 'node:test';
import assert from 'node:assert/strict';
import {
  backfillRazorpayTransactionIds,
  parseBackfillArgs,
} from '../scripts/backfill-razorpay-transaction-ids.js';

test('transaction ID backfill defaults to dry run and rejects conflicting options', () => {
  assert.deepEqual(parseBackfillArgs([]), { apply: false });
  assert.deepEqual(parseBackfillArgs(['--dry-run']), { apply: false });
  assert.deepEqual(parseBackfillArgs(['--apply']), { apply: true });
  assert.throws(() => parseBackfillArgs(['--apply', '--dry-run']), /without it, the script runs as a dry run/);
});

test('dry run paginates eligible bookings without writing payment data', async () => {
  const queries = [];
  const client = {
    async send(command) {
      assert.equal(command.constructor.name, 'QueryCommand');
      queries.push(command.input);
      if (queries.length === 1) {
        return {
          Items: [{ PK: 'BOOKING#one', SK: 'META', razorpayPaymentId: 'pay_one' }],
          LastEvaluatedKey: { PK: 'BOOKING#one', SK: 'META' },
        };
      }
      return {
        Items: [{ PK: 'BOOKING#two', SK: 'META', razorpayPaymentId: 'pay_two' }],
      };
    },
  };

  const report = await backfillRazorpayTransactionIds({
    client,
    tableName: 'hotel-elara-test',
    indexName: 'GSI2',
  });

  assert.deepEqual(report, { eligible: 2, updated: 0, skipped: 0 });
  assert.equal(queries.length, 2);
  assert.match(queries[0].FilterExpression, /attribute_not_exists\(razorpayTransactionId\)/);
  assert.deepEqual(queries[1].ExclusiveStartKey, { PK: 'BOOKING#one', SK: 'META' });
});

test('apply copies the existing payment ID only when the transaction field is still missing', async () => {
  let updateInput;
  const client = {
    async send(command) {
      if (command.constructor.name === 'QueryCommand') {
        return {
          Items: [{ PK: 'BOOKING#one', SK: 'META', razorpayPaymentId: 'pay_one' }],
        };
      }
      updateInput = command.input;
      return { Attributes: { razorpayTransactionId: 'pay_one' } };
    },
  };

  const report = await backfillRazorpayTransactionIds({
    client,
    tableName: 'hotel-elara-test',
    indexName: 'GSI2',
    apply: true,
  });

  assert.deepEqual(report, { eligible: 1, updated: 1, skipped: 0 });
  assert.deepEqual(updateInput.Key, { PK: 'BOOKING#one', SK: 'META' });
  assert.equal(updateInput.ExpressionAttributeValues[':paymentId'], 'pay_one');
  assert.match(updateInput.ConditionExpression, /attribute_not_exists\(razorpayTransactionId\)/);
});

test('apply skips a booking concurrently updated by payment confirmation', async () => {
  const client = {
    async send(command) {
      if (command.constructor.name === 'QueryCommand') {
        return {
          Items: [{ PK: 'BOOKING#one', SK: 'META', razorpayPaymentId: 'pay_one' }],
        };
      }
      const error = new Error('Condition no longer matches.');
      error.name = 'ConditionalCheckFailedException';
      throw error;
    },
  };

  const report = await backfillRazorpayTransactionIds({
    client,
    tableName: 'hotel-elara-test',
    indexName: 'GSI2',
    apply: true,
  });

  assert.deepEqual(report, { eligible: 1, updated: 0, skipped: 1 });
});
