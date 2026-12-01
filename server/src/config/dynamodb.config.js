import { environment } from './environment.js';

/**
 * Placeholder Amazon DynamoDB client configuration.
 * Future integration will use @aws-sdk/client-dynamodb and @aws-sdk/lib-dynamodb.
 */
export const dynamoDbConfig = {
  region: environment.aws.region,
  tablePrefix: environment.dynamodb.tablePrefix,
};

export default dynamoDbConfig;
