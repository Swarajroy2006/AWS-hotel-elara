import { environment } from './environment.js';

export const dynamoDbConfig = Object.freeze({
  region: environment.aws.region,
  tableName: environment.dynamodb.tableName,
  roomsIndex: environment.dynamodb.roomsIndex,
  guestBookingsIndex: environment.dynamodb.guestBookingsIndex,
  adminBookingsIndex: environment.dynamodb.adminBookingsIndex,
});
