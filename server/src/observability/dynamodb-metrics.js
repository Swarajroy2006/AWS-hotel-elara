import { dynamoDocumentClient } from '../config/aws.config.js';
import { environment } from '../config/environment.js';
import { logger } from '../utils/logger.js';
import { triggerAlertSafely } from './alerts.js';
import { metricsRegistry, recordDynamoDbMetric } from './metrics.js';

function commandName(command) {
  const raw = command?.constructor?.name || 'UnknownCommand';
  if (raw === 'GetCommand') return 'Get';
  if (raw === 'PutCommand') return 'Put';
  if (raw === 'UpdateCommand') return 'Update';
  if (raw === 'DeleteCommand') return 'Delete';
  if (raw === 'QueryCommand') return 'Query';
  if (raw === 'BatchGetCommand') return 'BatchGet';
  if (raw === 'TransactWriteCommand') return 'TransactWrite';
  if (raw === 'DescribeTableCommand') return 'DescribeTable';
  return raw.replace(/Command$/, '') || 'Unknown';
}

export function classifyDynamoError(error) {
  const name = String(error?.name || error?.Code || error?.code || '').trim();
  if (name === 'ConditionalCheckFailedException') return 'conditional_failure';
  if (name === 'TransactionCanceledException') return 'transaction_cancelled';
  if (
    name === 'ProvisionedThroughputExceededException' ||
    name === 'ThrottlingException' ||
    name === 'RequestLimitExceeded'
  ) {
    return 'throttling';
  }
  if (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    name === 'ETIMEDOUT' ||
    name === 'ESOCKETTIMEDOUT'
  ) {
    return 'timeout';
  }
  return 'aws_error';
}

export async function sendDynamoCommand(
  command,
  {
    client = dynamoDocumentClient,
    operationGroup = 'general',
    indexUsed = 'primary',
    isHealthCheck = false,
  } = {}
) {
  const startedAt = process.hrtime.bigint();
  const cmd = commandName(command);
  const resolvedIndex = command?.input?.IndexName || indexUsed || 'primary';

  try {
    const result = await client.send(command);
    const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    const awsRequestId = result?.$metadata?.requestId || null;

    const labels = {
      command: cmd,
      outcome: 'success',
      error_category: 'none',
      index_used: resolvedIndex,
      operation_group: operationGroup,
    };

    recordDynamoDbMetric('dynamodb_operations_total', labels);
    recordDynamoDbMetric('dynamodb_operation_duration_ms', labels, durationMs, true);

    if (cmd === 'TransactWrite') {
      recordDynamoDbMetric('dynamodb_transactions_total', { command: cmd, outcome: 'success', operation_group: operationGroup });
    }
    if (isHealthCheck || cmd === 'DescribeTable') {
      recordDynamoDbMetric('dynamodb_health_checks_total', { command: cmd, outcome: 'success' });
    }
    if (cmd === 'BatchGet' && result?.UnprocessedKeys) {
      const unprocessedCount = Object.values(result.UnprocessedKeys).reduce(
        (sum, tableEntry) => sum + (Array.isArray(tableEntry?.Keys) ? tableEntry.Keys.length : 0),
        0
      );
      if (unprocessedCount > 0) {
        recordDynamoDbMetric('dynamodb_unprocessed_keys_total', {
          command: cmd,
          operation_group: operationGroup,
        }, unprocessedCount);
      }
    }

    if (environment.observability.enabled) {
      logger.info('dynamodb.command', {
        command: cmd,
        operationGroup,
        indexUsed: resolvedIndex,
        outcome: 'success',
        durationMs,
        ...(awsRequestId ? { awsRequestId } : {}),
      });
    }

    return result;
  } catch (error) {
    const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    const errorCategory = classifyDynamoError(error);
    const awsRequestId = error?.$metadata?.requestId || error?.cause?.$metadata?.requestId || null;

    const labels = {
      command: cmd,
      outcome: 'error',
      error_category: errorCategory,
      index_used: resolvedIndex,
      operation_group: operationGroup,
    };

    recordDynamoDbMetric('dynamodb_operations_total', labels);
    recordDynamoDbMetric('dynamodb_operation_duration_ms', labels, durationMs, true);
    recordDynamoDbMetric('dynamodb_operation_errors_total', labels);

    if (cmd === 'TransactWrite') {
      recordDynamoDbMetric('dynamodb_transactions_total', {
        command: cmd,
        outcome: 'error',
        error_category: errorCategory,
        operation_group: operationGroup,
      });
    }
    if (isHealthCheck || cmd === 'DescribeTable') {
      recordDynamoDbMetric('dynamodb_health_checks_total', {
        command: cmd,
        outcome: 'error',
        error_category: errorCategory,
      });
    }

    if (errorCategory === 'conditional_failure' || errorCategory === 'transaction_cancelled') {
      recordDynamoDbMetric('dynamodb_conditional_failures_total', {
        command: cmd,
        error_category: errorCategory,
        operation_group: operationGroup,
      });
    }

    if (errorCategory === 'throttling') {
      recordDynamoDbMetric('dynamodb_throttles_total', {
        command: cmd,
        operation_group: operationGroup,
      });
      const throttleCount = metricsRegistry.getCounterTotal('dynamodb_throttles_total');
      if (throttleCount >= environment.observability.dynamodbThrottleThreshold) {
        triggerAlertSafely({
          alertName: 'dynamodb_throttling',
          severity: 'critical',
          metricValue: throttleCount,
          threshold: environment.observability.dynamodbThrottleThreshold,
          dedupeKey: cmd,
          remediationHint: 'Check DynamoDB provisioned/on-demand capacity, hot partition keys, and retry backoff.',
          metadata: { command: cmd, operationGroup },
        });
      }
    }

    if (environment.observability.enabled) {
      logger.warn('dynamodb.command_failed', {
        command: cmd,
        operationGroup,
        indexUsed: resolvedIndex,
        outcome: 'error',
        errorCategory,
        errorName: error?.name || 'Error',
        durationMs,
        ...(awsRequestId ? { awsRequestId } : {}),
      });
    }

    throw error;
  }
}
