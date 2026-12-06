import { createHash } from 'node:crypto';
import {
  BatchGetCommand,
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { DescribeTableCommand } from '@aws-sdk/client-dynamodb';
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

function contactHash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function testOtpKey(destinationHash) {
  return { PK: `TESTOTP#${destinationHash}`, SK: 'CHALLENGE' };
}

function conditionalAppError(error, message, code) {
  if (isConditionalFailure(error)) throw new AppError(409, message, code);
  throw error;
}

export class DynamoRepository {
  async healthCheck() {
    const result = await dynamoDocumentClient.send(new DescribeTableCommand({ TableName: tableName }));
    return result.Table?.TableStatus === 'ACTIVE';
  }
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

  async cleanupExpiredHolds(roomId, nights, nowEpoch = Math.floor(Date.now() / 1000)) {
    const reservations = await this.getReservations(roomId, nights);
    const expiredBookingIds = new Set(
      reservations
        .filter((reservation) =>
          reservation.status === 'HELD' && reservation.holdExpiresAtEpoch <= nowEpoch
        )
        .map((reservation) => reservation.bookingId)
    );

    for (const bookingId of expiredBookingIds) {
      const booking = await this.getBooking(bookingId);
      if (
        booking?.status === 'PENDING_PAYMENT' &&
        booking.holdExpiresAtEpoch <= nowEpoch
      ) {
        await this.expirePendingBooking(bookingId, nowEpoch);
      } else if (!booking) {
        await Promise.all(
          reservations
            .filter((reservation) =>
              reservation.bookingId === bookingId &&
              reservation.status === 'HELD' &&
              reservation.holdExpiresAtEpoch <= nowEpoch
            )
            .map((reservation) => this.releaseExpiredOrphanHold(roomId, reservation.SK, nowEpoch))
        );
      }
    }
  }

  async releaseExpiredOrphanHold(roomId, sortKey, nowEpoch) {
    try {
      await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `ROOM#${roomId}`, SK: sortKey },
          UpdateExpression: 'SET #status = :released, updatedAt = :now REMOVE holdExpiresAtEpoch, ttl',
          ConditionExpression: '#status = :held AND holdExpiresAtEpoch <= :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':released': 'RELEASED',
            ':held': 'HELD',
            ':now': new Date(nowEpoch * 1000).toISOString(),
            ':nowEpoch': nowEpoch,
          },
        })
      );
    } catch (error) {
      if (!isConditionalFailure(error)) throw error;
    }
  }

  async createPendingBooking(booking, nights, nowEpoch = Math.floor(Date.now() / 1000)) {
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
            GSI1PK: `USER#${booking.userId || booking.userSub}`,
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
            status: 'HELD',
            holdExpiresAtEpoch: booking.holdExpiresAtEpoch,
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

  async updatePaymentAttempt(bookingId, attemptId, nowEpoch, expectedAttemptId) {
    const current = await this.getBooking(bookingId);
    if (
      !current ||
      current.status !== 'PENDING_PAYMENT' ||
      current.holdExpiresAtEpoch <= nowEpoch
    ) {
      throw new AppError(409, 'The payment hold is no longer active.', 'PAYMENT_HOLD_EXPIRED');
    }
    if (current.paymentAttemptId !== expectedAttemptId) return current;
    const now = new Date(nowEpoch * 1000).toISOString();
    const attemptCondition = expectedAttemptId
      ? 'paymentAttemptId = :previousAttempt'
      : 'attribute_not_exists(paymentAttemptId)';
    try {
      const result = await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression:
            'SET paymentAttemptId = :attemptId, paymentStatus = :created, updatedAt = :now REMOVE paymentId, paymentFailureCode, simulatedAt, razorpayOrderId, razorpayOrderIds, razorpayPaymentId, paymentCapturedAt, GSI3PK, GSI3SK',
          ConditionExpression:
            `#status = :pending AND holdExpiresAtEpoch > :nowEpoch AND (paymentStatus = :failed OR paymentStatus = :created) AND ${attemptCondition}`,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':attemptId': attemptId,
            ':created': 'CREATED',
            ':failed': 'FAILED',
            ':pending': 'PENDING_PAYMENT',
            ...(expectedAttemptId ? { ':previousAttempt': expectedAttemptId } : {}),
            ':now': now,
            ':nowEpoch': nowEpoch,
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        const latest = await this.getBooking(bookingId);
        if (
          latest?.status === 'PENDING_PAYMENT' &&
          latest.holdExpiresAtEpoch > nowEpoch &&
          latest.paymentAttemptId !== expectedAttemptId
        ) {
          return latest;
        }
        throw new AppError(409, 'The payment hold is no longer active.', 'PAYMENT_HOLD_EXPIRED');
      }
      throw error;
    }
  }

  async confirmPendingBooking(bookingId, { attemptId, nowEpoch, simulatedAt }) {
    const current = await this.getBooking(bookingId);
    if (
      current?.status === 'CONFIRMED' &&
      current.paymentStatus === 'SIMULATED' &&
      current.paymentAttemptId === attemptId
    ) {
      return { booking: current, transitioned: false };
    }
    const TransactItems = [
      {
        Update: {
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression:
            'SET #status = :confirmed, paymentStatus = :simulated, simulatedAt = :simulatedAt, updatedAt = :simulatedAt REMOVE paymentFailureCode',
          ConditionExpression:
            '#status = :pending AND paymentAttemptId = :attemptId AND paymentStatus = :created AND holdExpiresAtEpoch > :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':confirmed': 'CONFIRMED',
            ':simulated': 'SIMULATED',
            ':simulatedAt': simulatedAt,
            ':attemptId': attemptId,
            ':created': 'CREATED',
            ':pending': 'PENDING_PAYMENT',
            ':nowEpoch': nowEpoch,
          },
        },
      },
      ...(current?.nights || []).map((date) => ({
        Update: {
          TableName: tableName,
          Key: { PK: `ROOM#${current.roomId}`, SK: `NIGHT#${date}` },
          UpdateExpression:
            'SET #status = :active, updatedAt = :simulatedAt REMOVE holdExpiresAtEpoch, ttl',
          ConditionExpression:
            '#status = :held AND bookingId = :bookingId AND holdExpiresAtEpoch > :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':active': 'ACTIVE',
            ':held': 'HELD',
            ':bookingId': bookingId,
            ':simulatedAt': simulatedAt,
            ':nowEpoch': nowEpoch,
          },
        },
      })),
    ];
    if (!current || current.status !== 'PENDING_PAYMENT') {
      throw new AppError(409, 'The booking is no longer eligible for payment confirmation.', 'BOOKING_CONFLICT');
    }

    try {
      await dynamoDocumentClient.send(new TransactWriteCommand({ TransactItems }));
      return { booking: await this.getBooking(bookingId), transitioned: true };
    } catch (error) {
      if (isConditionalFailure(error)) {
        const latest = await this.getBooking(bookingId);
        if (
          latest?.status === 'CONFIRMED' &&
          latest.paymentStatus === 'SIMULATED' &&
          latest.paymentAttemptId === attemptId
        ) {
          return { booking: latest, transitioned: false };
        }
        throw new AppError(409, 'The booking is no longer eligible for payment confirmation.', 'BOOKING_CONFLICT');
      }
      throw error;
    }
  }

  async expirePendingBooking(bookingId, nowEpoch) {
    const booking = await this.getBooking(bookingId);
    if (
      !booking ||
      booking.status !== 'PENDING_PAYMENT' ||
      booking.holdExpiresAtEpoch > nowEpoch
    ) {
      return false;
    }
    const now = new Date(nowEpoch * 1000).toISOString();
    const TransactItems = [
      {
        Update: {
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression:
            'SET #status = :expired, paymentStatus = :expired, updatedAt = :now',
          ConditionExpression: '#status = :pending AND holdExpiresAtEpoch <= :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':expired': 'EXPIRED',
            ':pending': 'PENDING_PAYMENT',
            ':now': now,
            ':nowEpoch': nowEpoch,
          },
        },
      },
      ...(booking.nights || []).map((date) => ({
        Update: {
          TableName: tableName,
          Key: { PK: `ROOM#${booking.roomId}`, SK: `NIGHT#${date}` },
          UpdateExpression:
            'SET #status = :released, updatedAt = :now REMOVE holdExpiresAtEpoch, ttl',
          ConditionExpression:
            '#status = :held AND bookingId = :bookingId AND holdExpiresAtEpoch <= :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':released': 'RELEASED',
            ':held': 'HELD',
            ':bookingId': bookingId,
            ':now': now,
            ':nowEpoch': nowEpoch,
          },
        },
      })),
    ];
    try {
      await dynamoDocumentClient.send(new TransactWriteCommand({ TransactItems }));
      return true;
    } catch (error) {
      if (isConditionalFailure(error)) return false;
      throw error;
    }
  }

  async markPaymentFailed(bookingId, { attemptId, failureCode, nowEpoch }) {
    const current = await this.getBooking(bookingId);
    if (
      current?.status === 'PENDING_PAYMENT' &&
      current.paymentStatus === 'FAILED' &&
      current.paymentAttemptId === attemptId
    ) {
      return current;
    }
    try {
      const result = await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression:
            'SET paymentStatus = :failed, paymentFailureCode = :failureCode, updatedAt = :now',
          ConditionExpression:
            '#status = :pending AND paymentAttemptId = :attemptId AND holdExpiresAtEpoch > :nowEpoch AND paymentStatus = :created',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':failed': 'FAILED',
            ':failureCode': failureCode || 'PAYMENT_FAILED',
            ':now': new Date(nowEpoch * 1000).toISOString(),
            ':pending': 'PENDING_PAYMENT',
            ':attemptId': attemptId,
            ':created': 'CREATED',
            ':nowEpoch': nowEpoch,
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The payment failure does not match an active booking.', 'BOOKING_CONFLICT');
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

  async listBookings({ userId, userSub, limit = 100 } = {}) {
    const ownerId = userId || userSub;
    const result = await queryAll(
      ownerId
        ? {
            TableName: tableName,
            IndexName: guestBookingsIndex,
            KeyConditionExpression: 'GSI1PK = :user',
            ExpressionAttributeValues: { ':user': `USER#${ownerId}` },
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

  async cancelBooking(bookingId, nights, expectedStatus = 'CONFIRMED') {
    const now = new Date().toISOString();
    const expectedReservationStatus = expectedStatus === 'PENDING_PAYMENT' ? 'HELD' : 'ACTIVE';
    const TransactItems = [
      {
        Update: {
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression: 'SET #status = :cancelled, updatedAt = :now',
          ConditionExpression:
            expectedStatus === 'PENDING_PAYMENT'
              ? '#status = :expected AND holdExpiresAtEpoch > :nowEpoch'
              : '#status = :expected',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':cancelled': 'CANCELLED',
            ':expected': expectedStatus,
            ':now': now,
            ...(expectedStatus === 'PENDING_PAYMENT'
              ? { ':nowEpoch': Math.floor(Date.now() / 1000) }
              : {}),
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
          UpdateExpression: 'SET #status = :released, updatedAt = :now REMOVE holdExpiresAtEpoch, ttl',
          ConditionExpression: '#status = :expected AND bookingId = :bookingId',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':released': 'RELEASED',
            ':expected': expectedReservationStatus,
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

  async createUser(user) {
    const emailKey = user.normalizedEmail
      ? `UNIQUE#EMAIL#${contactHash(user.normalizedEmail)}`
      : null;
    const phoneKey = user.normalizedPhoneNumber
      ? `UNIQUE#PHONE#${contactHash(user.normalizedPhoneNumber)}`
      : null;
    if (emailKey) {
      const existingEmail = await dynamoDocumentClient.send(
        new GetCommand({ TableName: tableName, Key: { PK: emailKey, SK: 'CONTACT' } })
      );
      if (existingEmail.Item) {
        throw new AppError(409, 'An account already uses this email address.', 'EMAIL_ALREADY_REGISTERED');
      }
    }
    if (phoneKey) {
      const existingPhone = await dynamoDocumentClient.send(
        new GetCommand({ TableName: tableName, Key: { PK: phoneKey, SK: 'CONTACT' } })
      );
      if (existingPhone.Item) {
        throw new AppError(409, 'An account already uses this phone number.', 'PHONE_ALREADY_REGISTERED');
      }
    }

    const now = user.createdAt;
    const TransactItems = [
      {
        Put: {
          TableName: tableName,
          Item: { ...user, PK: `USER#${user.userId}`, SK: 'META' },
          ConditionExpression: 'attribute_not_exists(PK)',
        },
      },
      ...(emailKey ? [{
        Put: {
          TableName: tableName,
          Item: { PK: emailKey, SK: 'CONTACT', userId: user.userId, createdAt: now },
          ConditionExpression: 'attribute_not_exists(PK)',
        },
      }] : []),
      ...(phoneKey
        ? [{
            Put: {
              TableName: tableName,
              Item: { PK: phoneKey, SK: 'CONTACT', userId: user.userId, createdAt: now },
              ConditionExpression: 'attribute_not_exists(PK)',
            },
          }]
        : []),
    ];

    try {
      await dynamoDocumentClient.send(new TransactWriteCommand({ TransactItems }));
      return user;
    } catch (error) {
      if (!isConditionalFailure(error)) throw error;
      const emailOwner = user.normalizedEmail
        ? await this.getUserByEmail(user.normalizedEmail)
        : null;
      if (emailOwner) {
        throw new AppError(409, 'An account already uses this email address.', 'EMAIL_ALREADY_REGISTERED');
      }
      const phoneOwner = phoneKey ? await this.getUserByPhone(user.normalizedPhoneNumber) : null;
      if (phoneOwner) {
        throw new AppError(409, 'An account already uses this phone number.', 'PHONE_ALREADY_REGISTERED');
      }
      throw new AppError(409, 'An account with this identifier already exists.', 'USER_ALREADY_REGISTERED');
    }
  }

  async getUserById(userId) {
    const result = await dynamoDocumentClient.send(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `USER#${userId}`, SK: 'META' },
        ConsistentRead: true,
      })
    );
    return result.Item || null;
  }

  async getUserByEmail(normalizedEmail) {
    return this.getUserByContact('EMAIL', normalizedEmail);
  }

  async getUserByPhone(normalizedPhoneNumber) {
    return this.getUserByContact('PHONE', normalizedPhoneNumber);
  }

  async getUserByContact(type, value) {
    const result = await dynamoDocumentClient.send(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `UNIQUE#${type}#${contactHash(value)}`, SK: 'CONTACT' },
        ConsistentRead: true,
      })
    );
    return result.Item ? this.getUserById(result.Item.userId) : null;
  }

  async updateUser(userId, updates, { incrementAuthVersion = false } = {}) {
    const names = {};
    const values = {};
    const assignments = [];
    Object.entries(updates).forEach(([key, value], index) => {
      names[`#field${index}`] = key;
      values[`:value${index}`] = value;
      assignments.push(`#field${index} = :value${index}`);
    });
    if (incrementAuthVersion) {
      names['#authVersion'] = 'authVersion';
      values[':zero'] = 0;
      values[':one'] = 1;
      assignments.push('#authVersion = if_not_exists(#authVersion, :zero) + :one');
    }
    const result = await dynamoDocumentClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `USER#${userId}`, SK: 'META' },
        UpdateExpression: `SET ${assignments.join(', ')}`,
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ReturnValues: 'ALL_NEW',
      })
    );
    return result.Attributes;
  }

  async createOtpChallenge(challenge, cooldownCutoffEpoch) {
    try {
      await dynamoDocumentClient.send(
        new PutCommand({
          TableName: tableName,
          Item: {
            ...challenge,
            PK: `OTP#${challenge.userId}`,
            SK: `${challenge.purpose}#${challenge.channel}`,
            ttl: challenge.expiresAtEpoch,
          },
          ConditionExpression:
            'attribute_not_exists(issuedAtEpoch) OR issuedAtEpoch <= :cutoff OR expiresAtEpoch <= :now',
          ExpressionAttributeValues: {
            ':cutoff': cooldownCutoffEpoch,
            ':now': challenge.issuedAtEpoch,
          },
        })
      );
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(429, 'Please wait before requesting another verification code.', 'OTP_RESEND_COOLDOWN');
      }
      throw error;
    }
  }

  async getOtpChallenge(userId, purpose, channel) {
    const result = await dynamoDocumentClient.send(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `OTP#${userId}`, SK: `${purpose}#${channel}` },
        ConsistentRead: true,
      })
    );
    return result.Item || null;
  }

  async getTestOtpChallenge(destinationHash) {
    const result = await dynamoDocumentClient.send(
      new GetCommand({
        TableName: tableName,
        Key: testOtpKey(destinationHash),
        ConsistentRead: true,
      })
    );
    return result.Item || null;
  }

  async putTestOtpChallenge(challenge, { expectedChallengeId, nowEpoch }) {
    const input = {
      TableName: tableName,
      Item: {
        ...challenge,
        ...testOtpKey(challenge.destinationHash || challenge.phoneHash),
        ttl: challenge.expiresAtEpoch,
      },
    };
    if (expectedChallengeId) {
      input.ConditionExpression =
        'challengeId = :expected OR expiresAtEpoch <= :now OR attribute_not_exists(PK)';
      input.ExpressionAttributeValues = {
        ':expected': expectedChallengeId,
        ':now': nowEpoch,
      };
    } else {
      input.ConditionExpression = 'attribute_not_exists(PK) OR expiresAtEpoch <= :now';
      input.ExpressionAttributeValues = { ':now': nowEpoch };
    }
    try {
      await dynamoDocumentClient.send(new PutCommand(input));
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The test OTP changed. Request a new code.', 'TEST_OTP_CONFLICT');
      }
      throw error;
    }
  }

  async restoreTestOtpChallenge(challenge, expectedChallengeId) {
    try {
      await dynamoDocumentClient.send(
        new PutCommand({
          TableName: tableName,
          Item: {
            ...challenge,
            ...testOtpKey(challenge.destinationHash || challenge.phoneHash),
            ttl: challenge.expiresAtEpoch,
          },
          ConditionExpression: 'challengeId = :expected',
          ExpressionAttributeValues: { ':expected': expectedChallengeId },
        })
      );
    } catch (error) {
      if (!isConditionalFailure(error)) throw error;
    }
  }

  async discardTestOtpChallenge(destinationHash, challengeId) {
    try {
      await dynamoDocumentClient.send(
        new DeleteCommand({
          TableName: tableName,
          Key: testOtpKey(destinationHash),
          ConditionExpression: 'challengeId = :challengeId',
          ExpressionAttributeValues: { ':challengeId': challengeId },
        })
      );
    } catch (error) {
      if (!isConditionalFailure(error)) throw error;
    }
  }

  async reserveTestOtpResend({ destinationHash, phoneHash, challengeId, nowEpoch, cooldownSeconds, maxAttempts }) {
    try {
      const result = await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: testOtpKey(destinationHash || phoneHash),
          UpdateExpression: 'SET lastSentAtEpoch = :now',
          ConditionExpression:
            'challengeId = :challengeId AND expiresAtEpoch > :now AND lastSentAtEpoch <= :cutoff AND attempts < :max AND attribute_not_exists(verifiedAt)',
          ExpressionAttributeValues: {
            ':challengeId': challengeId,
            ':now': nowEpoch,
            ':cutoff': nowEpoch - cooldownSeconds,
            ':max': maxAttempts,
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(429, 'Wait before requesting another test code.', 'TEST_OTP_RESEND_COOLDOWN');
      }
      throw error;
    }
  }

  async incrementTestOtpAttempts({ destinationHash, phoneHash, challengeId, nowEpoch, maxAttempts }) {
    try {
      const result = await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: testOtpKey(destinationHash || phoneHash),
          UpdateExpression: 'ADD attempts :one',
          ConditionExpression:
            'challengeId = :challengeId AND expiresAtEpoch > :now AND attempts < :max AND attribute_not_exists(verifiedAt)',
          ExpressionAttributeValues: {
            ':one': 1,
            ':challengeId': challengeId,
            ':now': nowEpoch,
            ':max': maxAttempts,
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(400, 'The test code is invalid or expired.', 'TEST_OTP_INVALID');
      }
      throw error;
    }
  }

  async consumeTestOtpChallenge({ destinationHash, phoneHash, challengeId, otpHash, nowEpoch, maxAttempts }) {
    try {
      const result = await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: testOtpKey(destinationHash || phoneHash),
          UpdateExpression: 'SET verifiedAt = :nowIso, #ttl = :now REMOVE encryptedOtp',
          ExpressionAttributeNames: { '#ttl': 'ttl' },
          ConditionExpression:
            'challengeId = :challengeId AND otpHash = :otpHash AND expiresAtEpoch > :now AND attempts < :max AND attribute_not_exists(verifiedAt)',
          ExpressionAttributeValues: {
            ':challengeId': challengeId,
            ':otpHash': otpHash,
            ':now': nowEpoch,
            ':nowIso': new Date(nowEpoch * 1000).toISOString(),
            ':max': maxAttempts,
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(400, 'The test code is invalid or expired.', 'TEST_OTP_INVALID');
      }
      throw error;
    }
  }

  async discardOtpChallenge({ userId, purpose, channel, challengeId }) {
    try {
      await dynamoDocumentClient.send(
        new DeleteCommand({
          TableName: tableName,
          Key: { PK: `OTP#${userId}`, SK: `${purpose}#${channel}` },
          ConditionExpression: 'challengeId = :challengeId',
          ExpressionAttributeValues: { ':challengeId': challengeId },
        })
      );
    } catch (error) {
      if (!isConditionalFailure(error)) throw error;
    }
  }

  async recordOtpDeliveryReference({ userId, purpose, channel, challengeId, reference }) {
    try {
      await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `OTP#${userId}`, SK: `${purpose}#${channel}` },
          UpdateExpression: 'SET providerReference = :reference',
          ConditionExpression: 'challengeId = :challengeId AND attribute_not_exists(consumedAt)',
          ExpressionAttributeValues: {
            ':reference': String(reference).slice(0, 256),
            ':challengeId': challengeId,
          },
        })
      );
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The verification challenge is no longer available.', 'OTP_INVALID');
      }
      throw error;
    }
  }

  async incrementOtpAttempts({ userId, purpose, channel, challengeId, nowEpoch, maxAttempts }) {
    try {
      const result = await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `OTP#${userId}`, SK: `${purpose}#${channel}` },
          UpdateExpression: 'ADD attempts :one',
          ConditionExpression:
            'challengeId = :challengeId AND expiresAtEpoch > :now AND attempts < :max AND attribute_not_exists(consumedAt)',
          ExpressionAttributeValues: {
            ':one': 1,
            ':challengeId': challengeId,
            ':now': nowEpoch,
            ':max': maxAttempts,
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
      }
      throw error;
    }
  }

  async consumeOtpChallenge({
    userId,
    purpose,
    channel,
    challengeId,
    otpHash,
    nowEpoch,
    maxAttempts,
    updates = {},
    incrementAuthVersion = false,
  }) {
    const challengeNames = { '#consumedAt': 'consumedAt', '#ttl': 'ttl' };
    const challengeValues = {
      ':now': nowEpoch,
      ':nowIso': new Date(nowEpoch * 1000).toISOString(),
      ':challengeId': challengeId,
      ':otpHash': otpHash,
      ':max': maxAttempts,
      ':ttl': nowEpoch,
    };
    const userNames = {};
    const userValues = { ':userNowIso': new Date(nowEpoch * 1000).toISOString() };
    const userAssignments = [];
    Object.entries(updates).forEach(([key, value], index) => {
      userNames[`#userField${index}`] = key;
      userValues[`:userValue${index}`] = value;
      userAssignments.push(`#userField${index} = :userValue${index}`);
    });
    userAssignments.push('#userUpdatedAt = :userNowIso');
    userNames['#userUpdatedAt'] = 'updatedAt';
    if (incrementAuthVersion) {
      userNames['#authVersion'] = 'authVersion';
      userValues[':zero'] = 0;
      userValues[':one'] = 1;
      userAssignments.push('#authVersion = if_not_exists(#authVersion, :zero) + :one');
    }

    try {
      await dynamoDocumentClient.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: tableName,
                Key: { PK: `OTP#${userId}`, SK: `${purpose}#${channel}` },
                UpdateExpression: 'SET #consumedAt = :nowIso, #ttl = :ttl',
                ConditionExpression:
                  'challengeId = :challengeId AND otpHash = :otpHash AND expiresAtEpoch > :now AND attempts < :max AND attribute_not_exists(consumedAt)',
                ExpressionAttributeNames: challengeNames,
                ExpressionAttributeValues: challengeValues,
              },
            },
            {
              Update: {
                TableName: tableName,
                Key: { PK: `USER#${userId}`, SK: 'META' },
                UpdateExpression: `SET ${userAssignments.join(', ')}`,
                ConditionExpression: 'attribute_exists(PK)',
                ExpressionAttributeNames: userNames,
                ExpressionAttributeValues: userValues,
              },
            },
          ],
        })
      );
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
      }
      throw error;
    }
    return this.getUserById(userId);
  }

  async consumeContactChange({
    userId,
    purpose,
    channel,
    challengeId,
    otpHash,
    nowEpoch,
    maxAttempts,
    contactType,
    value,
    normalizedValue,
    accountStatus,
  }) {
    const user = await this.getUserById(userId);
    if (!user) throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    const emailChange = contactType === 'email';
    const oldNormalized = emailChange ? user.normalizedEmail : user.normalizedPhoneNumber;
    const contactKey = `UNIQUE#${emailChange ? 'EMAIL' : 'PHONE'}#`;
    const newLockKey = `${contactKey}${contactHash(normalizedValue)}`;
    const nowIso = new Date(nowEpoch * 1000).toISOString();
    const TransactItems = [
      {
        Put: {
          TableName: tableName,
          Item: {
            PK: newLockKey,
            SK: 'CONTACT',
            userId,
            createdAt: nowIso,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        },
      },
      ...(oldNormalized ? [{
        Delete: {
          TableName: tableName,
          Key: { PK: `${contactKey}${contactHash(oldNormalized)}`, SK: 'CONTACT' },
          ConditionExpression: 'userId = :userId',
          ExpressionAttributeValues: { ':userId': userId },
        },
      }] : []),
      {
        Update: {
          TableName: tableName,
          Key: { PK: `OTP#${userId}`, SK: `${purpose}#${channel}` },
          UpdateExpression: 'SET #consumedAt = :nowIso, #ttl = :now',
          ConditionExpression:
            'challengeId = :challengeId AND otpHash = :otpHash AND expiresAtEpoch > :now AND attempts < :max AND attribute_not_exists(consumedAt)',
          ExpressionAttributeNames: { '#consumedAt': 'consumedAt', '#ttl': 'ttl' },
          ExpressionAttributeValues: {
            ':now': nowEpoch,
            ':nowIso': nowIso,
            ':challengeId': challengeId,
            ':otpHash': otpHash,
            ':max': maxAttempts,
          },
        },
      },
      {
        Update: {
          TableName: tableName,
          Key: { PK: `USER#${userId}`, SK: 'META' },
          UpdateExpression: emailChange
            ? 'SET email = :value, normalizedEmail = :normalized, emailVerified = :verified, accountStatus = :status, updatedAt = :nowIso'
            : 'SET phoneNumber = :value, normalizedPhoneNumber = :normalized, phoneVerified = :verified, accountStatus = :status, updatedAt = :nowIso',
          ConditionExpression: 'attribute_exists(PK) AND accountStatus = :active',
          ExpressionAttributeValues: {
            ':value': value,
            ':normalized': normalizedValue,
            ':verified': true,
            ':status': accountStatus,
            ':nowIso': nowIso,
            ':active': 'ACTIVE',
          },
        },
      },
    ];
    try {
      await dynamoDocumentClient.send(new TransactWriteCommand({ TransactItems }));
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'That contact detail is already in use or the verification has expired.', 'CONTACT_CHANGE_CONFLICT');
      }
      throw error;
    }
    return this.getUserById(userId);
  }

  async createSession(session) {
    await dynamoDocumentClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...session,
          PK: `SESSION#${session.tokenHash}`,
          SK: 'META',
          ttl: session.expiresAtEpoch,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      })
    );
    return session;
  }

  async getSession(tokenHash) {
    const result = await dynamoDocumentClient.send(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `SESSION#${tokenHash}`, SK: 'META' },
        ConsistentRead: true,
      })
    );
    return result.Item || null;
  }

  async touchSession(tokenHash, lastActivityAt) {
    try {
      const result = await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `SESSION#${tokenHash}`, SK: 'META' },
          UpdateExpression: 'SET lastActivityAt = :lastActivityAt',
          ConditionExpression: 'attribute_exists(PK) AND attribute_not_exists(revokedAt) AND expiresAtEpoch > :now',
          ExpressionAttributeValues: {
            ':lastActivityAt': lastActivityAt,
            ':now': Math.floor(Date.now() / 1000),
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) return null;
      throw error;
    }
  }

  async revokeSession(tokenHash, revokedAt) {
    try {
      await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `SESSION#${tokenHash}`, SK: 'META' },
          UpdateExpression: 'SET revokedAt = if_not_exists(revokedAt, :revokedAt)',
          ConditionExpression: 'attribute_exists(PK)',
          ExpressionAttributeValues: { ':revokedAt': revokedAt },
        })
      );
    } catch (error) {
      if (!isConditionalFailure(error)) throw error;
    }
  }

  async recordFailedLogin(userId, { maxAttempts, lockoutSeconds, nowEpoch }) {
    const result = await dynamoDocumentClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `USER#${userId}`, SK: 'META' },
        UpdateExpression: 'SET failedLoginAttempts = if_not_exists(failedLoginAttempts, :zero) + :one',
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeValues: { ':zero': 0, ':one': 1 },
        ReturnValues: 'ALL_NEW',
      })
    );
    if (result.Attributes.failedLoginAttempts >= maxAttempts) {
      await this.updateUser(userId, { lockedUntilEpoch: nowEpoch + lockoutSeconds });
    }
  }

  async clearFailedLogin(userId) {
    await dynamoDocumentClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `USER#${userId}`, SK: 'META' },
        UpdateExpression: 'SET failedLoginAttempts = :zero REMOVE lockedUntilEpoch',
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeValues: { ':zero': 0 },
      })
    );
  }

  async promoteFirstAdmin(userId) {
    try {
      await dynamoDocumentClient.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: tableName,
                Item: {
                  PK: 'SYSTEM#AUTH',
                  SK: 'ADMIN_BOOTSTRAP',
                  completedAt: new Date().toISOString(),
                },
                ConditionExpression: 'attribute_not_exists(PK)',
              },
            },
            {
              Update: {
                TableName: tableName,
                Key: { PK: `USER#${userId}`, SK: 'META' },
                UpdateExpression: 'SET #role = :admin, updatedAt = :now, authVersion = if_not_exists(authVersion, :zero) + :one',
                ConditionExpression: 'role = :guest AND emailVerified = :verified AND accountStatus = :active',
                ExpressionAttributeNames: { '#role': 'role' },
                ExpressionAttributeValues: {
                  ':admin': 'ADMIN',
                  ':guest': 'GUEST',
                  ':verified': true,
                  ':active': 'ACTIVE',
                  ':now': new Date().toISOString(),
                  ':zero': 0,
                  ':one': 1,
                },
              },
            },
          ],
        })
      );
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'Administrator bootstrap is unavailable or already completed.', 'ADMIN_BOOTSTRAP_CLOSED');
      }
      throw error;
    }
    return this.getUserById(userId);
  }

  async setUserRole(userId, role, expectedRole) {
    const now = new Date().toISOString();
    const values = {
      ':role': role,
      ':expectedRole': expectedRole,
      ':now': now,
      ':zero': 0,
      ':one': 1,
    };
    let condition = '#role = :expectedRole AND attribute_exists(PK)';
    if (role === 'ADMIN') {
      condition += ' AND accountStatus = :active AND emailVerified = :verified AND attribute_type(passwordHash, :stringType)';
      values[':active'] = 'ACTIVE';
      values[':verified'] = true;
      values[':stringType'] = 'S';
    }

    try {
      const result = await dynamoDocumentClient.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `USER#${userId}`, SK: 'META' },
          UpdateExpression: 'SET #role = :role, updatedAt = :now, authVersion = if_not_exists(authVersion, :zero) + :one',
          ConditionExpression: condition,
          ExpressionAttributeNames: { '#role': 'role' },
          ExpressionAttributeValues: values,
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The account role changed or the account is not eligible.', 'ROLE_CHANGE_CONFLICT');
      }
      throw error;
    }
  }
}
