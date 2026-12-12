/**
 * DynamoDB repository boundary.
 *
 * The production adapter still lives in the legacy module so existing imports
 * and tests remain stable. Domain-specific adapters can be moved here one at a
 * time and re-exported through this entry point.
 */
export { DynamoRepository } from '../dynamodb-repository.js';

export const DYNAMODB_REPOSITORY_BOUNDARY = Object.freeze({
  persistence: 'DynamoDB single-table adapter',
  preserveTransactions: true,
  preserveConditionalWrites: true,
});
