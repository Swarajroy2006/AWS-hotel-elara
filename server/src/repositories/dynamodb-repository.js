import {
  BatchGetCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { environment } from '../config/environment.js';
import { dynamoDocumentClient } from '../config/aws.config.js';
import { AppError } from '../utils/app-error.js';

const tableName = environment.dynamodb.tableName;
const roomsIndex = environment.dynamodb.roomsIndex;
const guestBookingsIndex = environment.dynamodb.guestBookingsIndex;
const adminBookingsIndex = environment.dynamodb.adminBookingsIndex;
const pageSize = 100;
const maxBatchGetAttempts = 5;
const baseBatchGetRetryDelayMs = 25;

async function queryAll(params) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const result = await dynamoDocumentClient.send(
      new QueryCommand({ ...params, ExclusiveStartKey, Limit: pageSize })
    );
    items.push(...(result.Items || []));
    ExclusiveStartKey = result.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

function isConditionalFailure(error) {
  return ['ConditionalCheckFailedException', 'TransactionCanceledException'].includes(error.name);
}

export class DynamoRepository {
  async listRooms() {
    return queryAll({
      TableName: tableName,
      IndexName: roomsIndex,
      KeyConditionExpression: 'GSI1PK = :rooms',
      ExpressionAttributeValues: { ':rooms': 'ROOMS' },
    });
  }

  async getRoom(roomId) {
    const result = await dynamoDocumentClient.send(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `ROOM#${roomId}`, SK: 'META' },
      })
    );
    return result.Item || null;
  }

  async saveRoom(room, { create = false, expectedUpdatedAt } = {}) {
    try {
      await dynamoDocumentClient.send(
        new PutCommand({
          TableName: tableName,
          Item: {
            ...room,
            PK: `ROOM#${room.roomId}`,
            SK: 'META',
            GSI1PK: 'ROOMS',
            GSI1SK: `${room.status}#${room.roomId}`,
          },
          ConditionExpression: create
            ? 'attribute_not_exists(PK)'
            : 'attribute_exists(PK) AND updatedAt = :expectedUpdatedAt',
          ...(create
            ? {}
            : { ExpressionAttributeValues: { ':expectedUpdatedAt': expectedUpdatedAt } }),
        })
      );
      return room;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The room changed or already exists. Reload and try again.', 'ROOM_CONFLICT');
      }
      throw error;
    }
  }

  async addRoomImage(roomId, image) {
    const result = await dynamoDocumentClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `ROOM#${roomId}`, SK: 'META' },
        UpdateExpression:
          'SET #images = list_append(if_not_exists(#images, :empty), :image), updatedAt = :now',
        ConditionExpression: 'attribute_exists(PK) AND #status = :active',
        ExpressionAttributeNames: { '#images': 'images', '#status': 'status' },
        ExpressionAttributeValues: {
          ':empty': [],
          ':image': [image],
          ':now': new Date().toISOString(),
          ':active': 'ACTIVE',
        },
        ReturnValues: 'ALL_NEW',
      })
    );
    return result.Attributes;
  }

  async removeRoomImage(roomId, key) {
    const room = await this.getRoom(roomId);
    if (!room) throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
    const images = (room.images || []).filter((image) => image.key !== key);
    if (images.length === (room.images || []).length) {
      throw new AppError(404, 'Room image not found.', 'ROOM_IMAGE_NOT_FOUND');
    }
    const result = await dynamoDocumentClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `ROOM#${roomId}`, SK: 'META' },
        UpdateExpression: 'SET #images = :images, updatedAt = :now',
        ConditionExpression: 'updatedAt = :previousUpdatedAt',
        ExpressionAttributeNames: { '#images': 'images' },
        ExpressionAttributeValues: {
          ':images': images,
          ':now': new Date().toISOString(),
          ':previousUpdatedAt': room.updatedAt,
        },
        ReturnValues: 'ALL_NEW',
      })
    );
    return result.Attributes;
  }

  async getReservations(roomId, nights) {
    if (nights.length === 0) return [];
    let keys = nights.map((date) => ({
      PK: `ROOM#${roomId}`,
      SK: `NIGHT#${date}`,
    }));
    const reservations = [];

    for (let attempt = 0; attempt < maxBatchGetAttempts; attempt += 1) {
      const response = await dynamoDocumentClient.send(
        new BatchGetCommand({
          RequestItems: {
            [tableName]: {
              Keys: keys,
              ConsistentRead: true,
            },
          },
        })
      );
      reservations.push(...(response.Responses?.[tableName] || []));

      const unprocessedKeys = response.UnprocessedKeys?.[tableName]?.Keys || [];
      if (unprocessedKeys.length === 0) return reservations;
      if (attempt === maxBatchGetAttempts - 1) break;

      const delayCeiling = Math.min(1000, baseBatchGetRetryDelayMs * 2 ** attempt);
      await new Promise((resolve) => setTimeout(resolve, Math.random() * delayCeiling));
      keys = unprocessedKeys;
    }

    throw new AppError(
      503,
      'DynamoDB returned unprocessed room reservation keys after retries.',
      'DYNAMODB_PARTIAL_READ'
    );
  }

  async createBooking(booking, nights) {
    const now = new Date().toISOString();
    const TransactItems = [
      {
        ConditionCheck: {
          TableName: tableName,
          Key: { PK: `ROOM#${booking.roomId}`, SK: 'META' },
          ConditionExpression: '#status = :active',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':active': 'ACTIVE' },
        },
      },
      {
        Put: {
          TableName: tableName,
          Item: {
            ...booking,
            PK: `BOOKING#${booking.bookingId}`,
            SK: 'META',
            GSI1PK: `USER#${booking.userSub}`,
            GSI1SK: `${booking.createdAt}#${booking.bookingId}`,
            GSI2PK: 'BOOKINGS',
            GSI2SK: `${booking.createdAt}#${booking.bookingId}`,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        },
      },
      ...nights.map((date) => ({
        Put: {
          TableName: tableName,
          Item: {
            PK: `ROOM#${booking.roomId}`,
            SK: `NIGHT#${date}`,
            bookingId: booking.bookingId,
            status: 'ACTIVE',
            updatedAt: now,
          },
          ConditionExpression: 'attribute_not_exists(PK) OR #status = :released',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':released': 'RELEASED' },
        },
      })),
    ];

    try {
      await dynamoDocumentClient.send(
        new TransactWriteCommand({ TransactItems, ReturnConsumedCapacity: 'TOTAL' })
      );
      return booking;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The room is no longer available for these dates.', 'ROOM_UNAVAILABLE');
      }
      throw error;
    }
  }

  async getBooking(bookingId) {
    const result = await dynamoDocumentClient.send(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
        ConsistentRead: true,
      })
    );
    return result.Item || null;
  }

  async listBookings({ userSub, limit = 100 } = {}) {
    const result = await queryAll(
      userSub
        ? {
            TableName: tableName,
            IndexName: guestBookingsIndex,
            KeyConditionExpression: 'GSI1PK = :user',
            ExpressionAttributeValues: { ':user': `USER#${userSub}` },
            ScanIndexForward: false,
          }
        : {
            TableName: tableName,
            IndexName: adminBookingsIndex,
            KeyConditionExpression: 'GSI2PK = :bookings',
            ExpressionAttributeValues: { ':bookings': 'BOOKINGS' },
            ScanIndexForward: false,
          }
    );
    return result.slice(0, limit);
  }

  async cancelBooking(bookingId, nights) {
    const now = new Date().toISOString();
    const TransactItems = [
      {
        Update: {
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression: 'SET #status = :cancelled, updatedAt = :now',
          ConditionExpression: '#status = :confirmed',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':cancelled': 'CANCELLED',
            ':confirmed': 'CONFIRMED',
            ':now': now,
          },
        },
      },
      ...nights.map((night) => ({
        Update: {
          TableName: tableName,
          Key: {
            PK: `ROOM#${night.roomId}`,
            SK: `NIGHT#${night.date}`,
          },
          UpdateExpression: 'SET #status = :released, updatedAt = :now',
          ConditionExpression: '#status = :active AND bookingId = :bookingId',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':released': 'RELEASED',
            ':active': 'ACTIVE',
            ':bookingId': bookingId,
            ':now': now,
          },
        },
      })),
    ];
    try {
      await dynamoDocumentClient.send(new TransactWriteCommand({ TransactItems }));
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The booking changed and could not be cancelled. Reload and try again.', 'BOOKING_CONFLICT');
      }
      throw error;
    }
    return this.getBooking(bookingId);
  }

  async setBookingStatus(bookingId, status) {
    const result = await dynamoDocumentClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
        UpdateExpression: 'SET #status = :status, updatedAt = :now',
        ConditionExpression: '#status = :confirmed',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':status': status,
          ':confirmed': 'CONFIRMED',
          ':now': new Date().toISOString(),
        },
        ReturnValues: 'ALL_NEW',
      })
    );
    return result.Attributes;
  }
}
