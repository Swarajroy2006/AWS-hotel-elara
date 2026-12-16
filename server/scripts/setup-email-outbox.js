import { DescribeTableCommand, UpdateTableCommand } from '@aws-sdk/client-dynamodb';
import { dynamoClient } from '../src/config/aws.config.js';
import { environment } from '../src/config/environment.js';

const tableName = environment.dynamodb.tableName;
const indexName = environment.dynamodb.emailEventsIndex;

if (!tableName) throw new Error('DYNAMODB_TABLE_NAME is required.');

const description = await dynamoClient.send(new DescribeTableCommand({ TableName: tableName }));
const table = description.Table;
const existing = table?.GlobalSecondaryIndexes?.find((index) => index.IndexName === indexName);

if (existing) {
  if (existing.IndexStatus === 'ACTIVE' || !existing.IndexStatus) {
    console.log(JSON.stringify({ action: 'verified', tableName, indexName, indexStatus: existing.IndexStatus || 'ACTIVE' }));
    process.exit(0);
  }
  console.log(JSON.stringify({ action: 'waiting', tableName, indexName, indexStatus: existing.IndexStatus }));
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const current = (await dynamoClient.send(new DescribeTableCommand({ TableName: tableName }))).Table;
    const index = current?.GlobalSecondaryIndexes?.find((item) => item.IndexName === indexName);
    if (index?.IndexStatus === 'ACTIVE') {
      console.log(JSON.stringify({ action: 'ready', tableName, indexName, indexStatus: index.IndexStatus }));
      process.exit(0);
    }
    if (index?.IndexStatus === 'DELETING') throw new Error(`DynamoDB index ${indexName} is being deleted.`);
  }
}

if (table?.TableStatus !== 'ACTIVE') {
  throw new Error(`DynamoDB table ${tableName} is not ACTIVE: ${table?.TableStatus || 'missing'}.`);
}

await dynamoClient.send(new UpdateTableCommand({
  TableName: tableName,
  AttributeDefinitions: [
    ...(table.AttributeDefinitions || []),
    { AttributeName: 'GSI4PK', AttributeType: 'S' },
    { AttributeName: 'GSI4SK', AttributeType: 'S' },
  ],
  GlobalSecondaryIndexUpdates: [{
    Create: {
      IndexName: indexName,
      KeySchema: [{ AttributeName: 'GSI4PK', KeyType: 'HASH' }, { AttributeName: 'GSI4SK', KeyType: 'RANGE' }],
      Projection: { ProjectionType: 'ALL' },
    },
  }],
}));

console.log(JSON.stringify({ action: 'created', tableName, indexName, status: 'CREATING' }));
for (;;) {
  await new Promise((resolve) => setTimeout(resolve, 5000));
  const current = (await dynamoClient.send(new DescribeTableCommand({ TableName: tableName }))).Table;
  const index = current?.GlobalSecondaryIndexes?.find((item) => item.IndexName === indexName);
  if (index?.IndexStatus === 'ACTIVE') {
    console.log(JSON.stringify({ action: 'ready', tableName, indexName, indexStatus: index.IndexStatus }));
    break;
  }
}
