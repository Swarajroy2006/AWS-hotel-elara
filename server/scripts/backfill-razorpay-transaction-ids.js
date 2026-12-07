import { QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { dynamoDocumentClient } from '../src/config/aws.config.js';
import { environment } from '../src/config/environment.js';
import { sendDynamoCommand } from '../src/observability/dynamodb-metrics.js';

const pageSize = 100;

export function parseBackfillArgs(argv = process.argv.slice(2)) {
  if (
    argv.some((arg) => !['--apply', '--dry-run'].includes(arg)) ||
    (argv.includes('--apply') && argv.includes('--dry-run'))
  ) {
    throw new Error('Use --apply to write updates; without it, the script runs as a dry run.');
  }
  return { apply: argv.includes('--apply') };
}

export async function backfillRazorpayTransactionIds({
  client = dynamoDocumentClient,
  tableName = environment.dynamodb.tableName,
  indexName = environment.dynamodb.adminBookingsIndex,
  apply = false,
} = {}) {
  if (!tableName || !indexName) {
    throw new Error('A DynamoDB table and admin bookings index must be configured.');
  }

  const report = { eligible: 0, updated: 0, skipped: 0 };
  let ExclusiveStartKey;

  do {
    const result = await sendDynamoCommand(
      new QueryCommand({
        TableName: tableName,
        IndexName: indexName,
        KeyConditionExpression: 'GSI2PK = :bookings',
        FilterExpression:
          'begins_with(PK, :bookingPrefix) AND SK = :meta AND attribute_exists(razorpayPaymentId) AND attribute_not_exists(razorpayTransactionId)',
        ProjectionExpression: 'PK, SK, razorpayPaymentId',
        ExpressionAttributeValues: {
          ':bookings': 'BOOKINGS',
          ':bookingPrefix': 'BOOKING#',
          ':meta': 'META',
        },
        Limit: pageSize,
        ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
      }),
      { client, operationGroup: 'payment_transaction_backfill', indexUsed: indexName }
    );

    const candidates = result.Items || [];
    report.eligible += candidates.length;
    if (apply) {
      for (const candidate of candidates) {
        try {
          const updated = await sendDynamoCommand(
            new UpdateCommand({
              TableName: tableName,
              Key: { PK: candidate.PK, SK: candidate.SK },
              UpdateExpression: 'SET razorpayTransactionId = :paymentId',
              ConditionExpression:
                'attribute_not_exists(razorpayTransactionId) AND razorpayPaymentId = :paymentId',
              ExpressionAttributeValues: { ':paymentId': candidate.razorpayPaymentId },
              ReturnValues: 'UPDATED_NEW',
            }),
            { client, operationGroup: 'payment_transaction_backfill' }
          );
          if (updated.Attributes?.razorpayTransactionId !== candidate.razorpayPaymentId) {
            throw new Error('DynamoDB did not confirm the transaction ID update.');
          }
          report.updated += 1;
        } catch (error) {
          if (error.name === 'ConditionalCheckFailedException') {
            report.skipped += 1;
            continue;
          }
          throw error;
        }
      }
    }

    ExclusiveStartKey = result.LastEvaluatedKey;
  } while (ExclusiveStartKey);

  return report;
}

async function main() {
  if (environment.dataStore !== 'dynamodb') {
    throw new Error('Set DATA_STORE=dynamodb to backfill persistent booking records.');
  }

  const { apply } = parseBackfillArgs();
  const report = await backfillRazorpayTransactionIds({ apply });
  console.info(
    `${apply ? 'Applied' : 'Dry run'} payment transaction ID backfill: `
    + `${report.eligible} eligible, ${report.updated} updated, ${report.skipped} skipped.`
  );
}

if (process.argv[1]?.endsWith('backfill-razorpay-transaction-ids.js')) {
  main().catch((error) => {
    console.error('Payment transaction ID backfill failed:', error.message);
    process.exitCode = 1;
  });
}
