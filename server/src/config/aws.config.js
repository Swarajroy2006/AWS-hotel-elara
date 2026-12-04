import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { environment } from './environment.js';

const clientOptions = environment.aws.region ? { region: environment.aws.region } : {};

export const dynamoClient = new DynamoDBClient(clientOptions);
export const dynamoDocumentClient = DynamoDBDocumentClient.from(dynamoClient, {
  marshallOptions: { removeUndefinedValues: true },
});
export const s3Client = new S3Client(clientOptions);
export const cognitoClient = new CognitoIdentityProviderClient({
  ...clientOptions,
  maxAttempts: 1,
});
