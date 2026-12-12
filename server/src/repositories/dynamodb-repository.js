import { createHash } from 'node:crypto';
import {
  BatchGetCommand,
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { DescribeTableCommand } from '@aws-sdk/client-dynamodb';
import { environment } from '../config/environment.js';
import { sendDynamoCommand } from '../observability/dynamodb-metrics.js';
import { AppError } from '../utils/app-error.js';
import {
  compareAdminBookings,
  matchesAdminBookingFilters,
} from '../utils/admin-booking-query.js';
import { decodeCursor, encodeCursor } from '../utils/pagination.js';
import { createTimelineEvent, getBookingRoomNights } from '../services/booking-domain.js';
import { CONTENT_TYPES } from '../validators/content-schemas.js';

function stripUndefined(value) {
  if (Array.isArray(value)) {
    return value.map(stripUndefined).filter((item) => item !== undefined);
  }
  if (value && typeof value === 'object') {
    const cleaned = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned;
  }
  return value;
}

function padSortOrder(sortOrder = 0) {
  return String(Math.max(0, Math.min(999999, Number(sortOrder) || 0))).padStart(6, '0');
}

function contentKey(contentType, contentId) {
  return { PK: `CONTENT#${contentType}#${contentId}`, SK: 'META' };
}

function contentSlugKey(contentType, slug) {
  return { PK: `UNIQUE#CONTENT_SLUG#${contentType}#${slug}`, SK: 'LOCK' };
}

function contentGsiKeys(item) {
  return {
    GSI1PK: `CONTENT#${item.contentType}`,
    GSI1SK: `${item.status}#${padSortOrder(item.sortOrder)}#${item.contentId}`,
  };
}

function normalizeRoomNightsInput(booking, nightsOrRoomNights = []) {
  return nightsOrRoomNights.map((item) =>
    typeof item === 'string' ? { roomId: booking.roomId, date: item } : item
  );
}

const tableName = environment.dynamodb.tableName;
const roomsIndex = environment.dynamodb.roomsIndex;
const guestBookingsIndex = environment.dynamodb.guestBookingsIndex;
const adminBookingsIndex = environment.dynamodb.adminBookingsIndex;
const paymentOrdersIndex = environment.dynamodb.paymentOrdersIndex;
const emailEventsIndex = environment.dynamodb.emailEventsIndex;
const pageSize = 100;
const maxBatchGetAttempts = 5;
const baseBatchGetRetryDelayMs = 25;

async function queryAll(params) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const result = await sendDynamoCommand(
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

export class DynamoRepository {
  async healthCheck() {
    const result = await sendDynamoCommand(new DescribeTableCommand({ TableName: tableName }), {
      isHealthCheck: true,
      operationGroup: 'health',
    });
    return result.Table?.TableStatus === 'ACTIVE';
  }

  async putEmailEvent(event) {
    const idempotencyHash = contactHash(event.idempotencyKey);
    const eventItem = { ...stripUndefined(event), PK: `EMAIL_EVENT#${event.eventId}`, SK: 'META', ...(event.status === 'PENDING' ? { GSI4PK: 'EMAIL#PENDING', GSI4SK: `${event.availableAt}#${event.eventId}` } : {}) };
    const lockItem = { PK: `EMAIL_IDEMPOTENCY#${idempotencyHash}`, SK: 'LOCK', eventId: event.eventId, createdAt: event.createdAt };
    try { await sendDynamoCommand(new TransactWriteCommand({ TransactItems: [{ Put: { TableName: tableName, Item: eventItem, ConditionExpression: 'attribute_not_exists(PK)' } }, { Put: { TableName: tableName, Item: lockItem, ConditionExpression: 'attribute_not_exists(PK)' } }] })); return { duplicate: false, event }; }
    catch (error) { if (!isConditionalFailure(error)) throw error; const lock = await sendDynamoCommand(new GetCommand({ TableName: tableName, Key: { PK: lockItem.PK, SK: lockItem.SK }, ConsistentRead: true })); if (lock.Item?.eventId) return { duplicate: true, event: await this.getEmailEvent(lock.Item.eventId) }; throw error; }
  }
  async getEmailEvent(eventId) { const result = await sendDynamoCommand(new GetCommand({ TableName: tableName, Key: { PK: `EMAIL_EVENT#${eventId}`, SK: 'META' }, ConsistentRead: true })); return result.Item || null; }
  async listEmailEvents({ statuses = [], availableBefore, limit = 10 } = {}) { const items = []; try { for (const status of statuses) { const result = await sendDynamoCommand(new QueryCommand({ TableName: tableName, IndexName: emailEventsIndex, ScanIndexForward: true, Limit: limit, KeyConditionExpression: 'GSI4PK = :pk AND GSI4SK <= :before', ExpressionAttributeValues: { ':pk': `EMAIL#${status}`, ':before': `${availableBefore || new Date().toISOString()}~` } })); items.push(...(result.Items || [])); } } catch (error) { if (!/backfilling|does not exist/i.test(String(error?.message || ''))) throw error; let ExclusiveStartKey; do { const result = await sendDynamoCommand(new ScanCommand({ TableName: tableName, Limit: Math.max(limit * 5, 50), ExclusiveStartKey, FilterExpression: '#status IN (:pending, :retrying) AND availableAt <= :before', ExpressionAttributeNames: { '#status': 'status' }, ExpressionAttributeValues: { ':pending': 'PENDING', ':retrying': 'RETRYING', ':before': availableBefore || new Date().toISOString() } })); items.push(...(result.Items || [])); ExclusiveStartKey = result.LastEvaluatedKey; } while (ExclusiveStartKey && items.length < limit); } return items.sort((a, b) => String(a.availableAt).localeCompare(String(b.availableAt))).slice(0, limit); }
  async claimEmailEvent(eventId, workerId, lockedAt) { try { const result = await sendDynamoCommand(new UpdateCommand({ TableName: tableName, Key: { PK: `EMAIL_EVENT#${eventId}`, SK: 'META' }, ReturnValues: 'ALL_NEW', UpdateExpression: 'SET #status = :processing, GSI4PK = :gsi4pk, GSI4SK = :gsi4sk, lockedBy = :worker, lockedAt = :lockedAt, updatedAt = :lockedAt', ConditionExpression: '(#status = :pending OR #status = :retrying) AND availableAt <= :lockedAt', ExpressionAttributeNames: { '#status': 'status' }, ExpressionAttributeValues: { ':processing': 'PROCESSING', ':pending': 'PENDING', ':retrying': 'RETRYING', ':gsi4pk': 'EMAIL#PROCESSING', ':gsi4sk': `${lockedAt}#${eventId}`, ':worker': workerId, ':lockedAt': lockedAt } })); return result.Attributes; } catch (error) { if (isConditionalFailure(error)) return null; throw error; } }
  async updateEmailEvent(eventId, updates) { const names = {}; const values = {}; const assignments = []; Object.entries(updates).forEach(([key, value], index) => { names[`#field${index}`] = key; values[`:value${index}`] = value; assignments.push(`#field${index} = :value${index}`); }); const terminal = updates.status && !['PENDING', 'RETRYING', 'PROCESSING'].includes(updates.status); if (updates.status === 'PENDING' || updates.status === 'RETRYING' || updates.status === 'PROCESSING') { names['#gsi4pk'] = 'GSI4PK'; names['#gsi4sk'] = 'GSI4SK'; values[':gsi4pk'] = `EMAIL#${updates.status}`; values[':gsi4sk'] = `${updates.availableAt || new Date().toISOString()}#${eventId}`; assignments.push('#gsi4pk = :gsi4pk', '#gsi4sk = :gsi4sk'); } const result = await sendDynamoCommand(new UpdateCommand({ TableName: tableName, Key: { PK: `EMAIL_EVENT#${eventId}`, SK: 'META' }, UpdateExpression: `SET ${assignments.join(', ')}${terminal ? ' REMOVE GSI4PK, GSI4SK' : ''}`, ConditionExpression: 'attribute_exists(PK)', ExpressionAttributeNames: names, ExpressionAttributeValues: values, ReturnValues: 'ALL_NEW' })); return result.Attributes; }
  async releaseStaleEmailClaims(before) { let items; try { const result = await sendDynamoCommand(new QueryCommand({ TableName: tableName, IndexName: emailEventsIndex, KeyConditionExpression: 'GSI4PK = :pk', ExpressionAttributeValues: { ':pk': 'EMAIL#PROCESSING' } })); items = result.Items || []; } catch (error) { if (!/backfilling|does not exist/i.test(String(error?.message || ''))) throw error; const result = await sendDynamoCommand(new ScanCommand({ TableName: tableName, Limit: 100, FilterExpression: '#status = :processing AND lockedAt < :before', ExpressionAttributeNames: { '#status': 'status' }, ExpressionAttributeValues: { ':processing': 'PROCESSING', ':before': before } })); items = result.Items || []; } let released = 0; for (const event of items) { if (event.lockedAt && event.lockedAt < before) { await this.updateEmailEvent(event.eventId, { status: 'RETRYING', availableAt: new Date().toISOString(), lockedAt: null, lockedBy: null, updatedAt: new Date().toISOString() }); released += 1; } } return released; }
  async listRooms() {
    return queryAll({
      TableName: tableName,
      IndexName: roomsIndex,
      KeyConditionExpression: 'GSI1PK = :rooms',
      ExpressionAttributeValues: { ':rooms': 'ROOMS' },
    });
  }

  async getRoom(roomId) {
    const result = await sendDynamoCommand(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `ROOM#${roomId}`, SK: 'META' },
      })
    );
    return result.Item || null;
  }

  async saveRoom(room, { create = false, expectedUpdatedAt } = {}) {
    try {
      await sendDynamoCommand(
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
    const result = await sendDynamoCommand(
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
    const result = await sendDynamoCommand(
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
      const response = await sendDynamoCommand(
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

  async cleanupExpiredHolds(roomIdOrRooms, nights, nowEpoch = Math.floor(Date.now() / 1000)) {
    const roomIds = Array.isArray(roomIdOrRooms) ? roomIdOrRooms : [roomIdOrRooms];
    const reservationsByRoom = await Promise.all(
      roomIds.filter(Boolean).map(async (roomId) => ({
        roomId,
        reservations: await this.getReservations(roomId, nights),
      }))
    );

    const expiredBookingIds = new Set();
    for (const { reservations } of reservationsByRoom) {
      for (const reservation of reservations) {
        if (reservation.status === 'HELD' && reservation.holdExpiresAtEpoch <= nowEpoch) {
          expiredBookingIds.add(reservation.bookingId);
        }
      }
    }

    for (const bookingId of expiredBookingIds) {
      const booking = await this.getBooking(bookingId);
      if (
        booking?.status === 'PENDING_PAYMENT' &&
        booking.holdExpiresAtEpoch <= nowEpoch
      ) {
        await this.expirePendingBooking(bookingId, nowEpoch);
      } else if (!booking) {
        for (const { roomId, reservations } of reservationsByRoom) {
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
  }

  async releaseExpiredOrphanHold(roomId, sortKey, nowEpoch) {
    try {
      await sendDynamoCommand(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `ROOM#${roomId}`, SK: sortKey },
          UpdateExpression: 'SET #status = :released, updatedAt = :now REMOVE holdExpiresAtEpoch, #ttl',
          ConditionExpression: '#status = :held AND holdExpiresAtEpoch <= :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status', '#ttl': 'ttl' },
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

  async createPendingBooking(booking, nightsOrRoomNights, _nowEpoch = Math.floor(Date.now() / 1000)) {
    const now = new Date().toISOString();
    const roomNights = normalizeRoomNightsInput(booking, nightsOrRoomNights);
    const roomIds = [...new Set(roomNights.map((night) => night.roomId))];
    const TransactItems = [
      ...roomIds.map((roomId) => ({
        ConditionCheck: {
          TableName: tableName,
          Key: { PK: `ROOM#${roomId}`, SK: 'META' },
          ConditionExpression: '#status = :active',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':active': 'ACTIVE' },
        },
      })),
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
            GSI3PK: `PAYMENT_ORDER#${booking.razorpayOrderId}`,
            GSI3SK: `BOOKING#${booking.bookingId}`,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        },
      },
      ...roomNights.map((night) => ({
        Put: {
          TableName: tableName,
          Item: {
            PK: `ROOM#${night.roomId}`,
            SK: `NIGHT#${night.date}`,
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

    if (TransactItems.length > 100) {
      throw new AppError(
        400,
        'Selected rooms and nights exceed the maximum single-transaction reservation limit.',
        'RESERVATION_LIMIT_EXCEEDED'
      );
    }

    try {
      await sendDynamoCommand(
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

  async updatePaymentAttempt(bookingId, attemptId, nowEpoch, expectedAttemptId, { timelineEvent } = {}) {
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
    const nextTimeline = timelineEvent
      ? [...(Array.isArray(current.timeline) ? current.timeline : []), timelineEvent]
      : undefined;
    try {
      const result = await sendDynamoCommand(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression:
            `SET paymentAttemptId = :attemptId, paymentStatus = :created, updatedAt = :now${nextTimeline ? ', timeline = :timeline' : ''} REMOVE paymentId, paymentFailureCode, simulatedAt, razorpayOrderId, razorpayOrderIds, razorpayPaymentId, paymentCapturedAt, GSI3PK, GSI3SK`,
          ConditionExpression:
            `#status = :pending AND holdExpiresAtEpoch > :nowEpoch AND (paymentStatus = :failed OR paymentStatus = :created) AND ${attemptCondition}`,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':attemptId': attemptId,
            ':created': 'CREATED',
            ':failed': 'FAILED',
            ':pending': 'PENDING_PAYMENT',
            ...(expectedAttemptId ? { ':previousAttempt': expectedAttemptId } : {}),
            ...(nextTimeline ? { ':timeline': nextTimeline } : {}),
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

  async findBookingByOrderId(orderId) {
    const items = await queryAll({
      TableName: tableName,
      IndexName: paymentOrdersIndex,
      KeyConditionExpression: 'GSI3PK = :order',
      ExpressionAttributeValues: { ':order': `PAYMENT_ORDER#${orderId}` },
      Limit: 2,
    });
    return items[0]?.bookingId ? this.getBooking(items[0].bookingId) : null;
  }

  async updatePaymentOrder(bookingId, orderId, nowEpoch, expectedOrderId) {
    const current = await this.getBooking(bookingId);
    if (
      !current ||
      current.status !== 'PENDING_PAYMENT' ||
      current.holdExpiresAtEpoch <= nowEpoch
    ) {
      throw new AppError(409, 'The payment hold is no longer active.', 'PAYMENT_HOLD_EXPIRED');
    }
    if (current.razorpayOrderId !== expectedOrderId) return current;
    const now = new Date(nowEpoch * 1000).toISOString();
    const TransactItems = [];
    if (current.razorpayOrderId) {
      TransactItems.push({
        Put: {
          TableName: tableName,
          Item: {
            PK: `PAYMENT_ORDER#${current.razorpayOrderId}`,
            SK: `BOOKING#${bookingId}`,
            GSI3PK: `PAYMENT_ORDER#${current.razorpayOrderId}`,
            GSI3SK: `BOOKING#${bookingId}`,
            entityType: 'PAYMENT_ORDER',
            bookingId,
            orderId: current.razorpayOrderId,
            createdAt: now,
            ttl: nowEpoch + 90 * 24 * 60 * 60,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        },
      });
    }
    TransactItems.push({
      Update: {
        TableName: tableName,
        Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
        UpdateExpression:
          'SET razorpayOrderId = :orderId, razorpayOrderIds = list_append(if_not_exists(razorpayOrderIds, :empty), :orders), paymentStatus = :created, GSI3PK = :orderPk, GSI3SK = :bookingSk, updatedAt = :now',
        ConditionExpression:
          '#status = :pending AND holdExpiresAtEpoch > :nowEpoch AND razorpayOrderId = :previousOrder',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':orderId': orderId,
          ':empty': [],
          ':orders': [orderId],
          ':created': 'CREATED',
          ':orderPk': `PAYMENT_ORDER#${orderId}`,
          ':bookingSk': `BOOKING#${bookingId}`,
          ':pending': 'PENDING_PAYMENT',
          ':previousOrder': expectedOrderId,
          ':now': now,
          ':nowEpoch': nowEpoch,
        },
      },
    });
    try {
      await sendDynamoCommand(new TransactWriteCommand({ TransactItems }));
      return this.getBooking(bookingId);
    } catch (error) {
      if (isConditionalFailure(error)) {
        const latest = await this.getBooking(bookingId);
        if (
          latest?.status === 'PENDING_PAYMENT' &&
          latest.holdExpiresAtEpoch > nowEpoch &&
          latest.razorpayOrderId !== expectedOrderId
        ) {
          return latest;
        }
        throw new AppError(409, 'The payment hold is no longer active.', 'PAYMENT_HOLD_EXPIRED');
      }
      throw error;
    }
  }

  async confirmPendingBooking(
    bookingId,
    {
      attemptId,
      orderId,
      paymentId,
      nowEpoch,
      simulatedAt,
      capturedAt,
      timelineEvent,
      invoiceId,
      confirmationEmailStatus,
    }
  ) {
    const isRazorpay = Boolean(orderId || paymentId);
    const current = await this.getBooking(bookingId);
    if (isRazorpay) {
      if (current?.status === 'CONFIRMED' && current.razorpayPaymentId === paymentId) {
        return { booking: current, transitioned: false };
      }
    } else if (current?.status === 'CONFIRMED' && (!attemptId || current.paymentAttemptId === attemptId)) {
      return { booking: current, transitioned: false };
    }
    if (!current || current.status !== 'PENDING_PAYMENT') {
      throw new AppError(409, 'The booking is no longer eligible for payment confirmation.', 'BOOKING_CONFLICT');
    }
    const roomNights = getBookingRoomNights(current);
    const nextTimeline = timelineEvent
      ? [...(Array.isArray(current.timeline) ? current.timeline : []), timelineEvent]
      : undefined;
    const extraSetClauses = [
      ...(invoiceId ? ['invoiceId = :invoiceId'] : []),
      ...(confirmationEmailStatus ? ['confirmationEmailStatus = :confirmationEmailStatus'] : []),
      ...(nextTimeline ? ['timeline = :timeline'] : []),
    ];
    const effectiveTimestamp = capturedAt || simulatedAt || new Date(nowEpoch * 1000).toISOString();
    const TransactItems = [
      {
        Update: {
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression: isRazorpay
            ? `SET #status = :confirmed, paymentStatus = :captured, amountPaidMinorUnits = paymentAmount, amountDueMinorUnits = :zero, razorpayPaymentId = :paymentId, razorpayTransactionId = :paymentId, paymentCapturedAt = :capturedAt, updatedAt = :capturedAt${extraSetClauses.length ? `, ${extraSetClauses.join(', ')}` : ''}`
            : `SET #status = :confirmed, paymentStatus = :simulated, amountPaidMinorUnits = paymentAmount, amountDueMinorUnits = :zero, simulatedAt = :simulatedAt, updatedAt = :simulatedAt${extraSetClauses.length ? `, ${extraSetClauses.join(', ')}` : ''} REMOVE paymentFailureCode`,
          ConditionExpression: isRazorpay
            ? '#status = :pending AND razorpayOrderId = :orderId AND paymentStatus <> :captured AND holdExpiresAtEpoch > :nowEpoch'
            : `#status = :pending AND ${attemptId ? 'paymentAttemptId = :attemptId AND ' : ''}paymentStatus <> :simulated AND holdExpiresAtEpoch > :nowEpoch`,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':confirmed': 'CONFIRMED',
            ':pending': 'PENDING_PAYMENT',
            ':zero': 0,
            ':nowEpoch': nowEpoch,
            ...(isRazorpay
              ? {
                  ':captured': 'CAPTURED',
                  ':paymentId': paymentId,
                  ':capturedAt': effectiveTimestamp,
                  ':orderId': orderId,
                }
              : {
                  ':simulated': 'SIMULATED',
                  ':simulatedAt': effectiveTimestamp,
                  ...(attemptId ? { ':attemptId': attemptId } : {}),
                }),
            ...(invoiceId ? { ':invoiceId': invoiceId } : {}),
            ...(confirmationEmailStatus ? { ':confirmationEmailStatus': confirmationEmailStatus } : {}),
            ...(nextTimeline ? { ':timeline': nextTimeline } : {}),
          },
        },
      },
      ...roomNights.map((night) => ({
        Update: {
          TableName: tableName,
          Key: { PK: `ROOM#${night.roomId}`, SK: `NIGHT#${night.date}` },
          UpdateExpression:
            'SET #status = :active, updatedAt = :updatedAt REMOVE holdExpiresAtEpoch, #ttl',
          ConditionExpression:
            '#status = :held AND bookingId = :bookingId AND holdExpiresAtEpoch > :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status', '#ttl': 'ttl' },
          ExpressionAttributeValues: {
            ':active': 'ACTIVE',
            ':held': 'HELD',
            ':bookingId': bookingId,
            ':updatedAt': effectiveTimestamp,
            ':nowEpoch': nowEpoch,
          },
        },
      })),
    ];

    try {
      await sendDynamoCommand(new TransactWriteCommand({ TransactItems }));
      return { booking: await this.getBooking(bookingId), transitioned: true };
    } catch (error) {
      if (isConditionalFailure(error)) {
        const latest = await this.getBooking(bookingId);
        if (
          isRazorpay
            ? latest?.status === 'CONFIRMED' && latest.razorpayPaymentId === paymentId
            : latest?.status === 'CONFIRMED' && (!attemptId || latest.paymentAttemptId === attemptId)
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
    const roomNights = getBookingRoomNights(booking);
    const nextTimeline = [
      ...(Array.isArray(booking.timeline) ? booking.timeline : []),
      createTimelineEvent({
        type: 'BOOKING_EXPIRED',
        label: 'Payment hold expired',
        description: 'The room hold expired before payment was completed.',
        actorType: 'SYSTEM',
        timestamp: now,
      }),
    ];
    const TransactItems = [
      {
        Update: {
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression:
            'SET #status = :expired, paymentStatus = :expired, updatedAt = :now, timeline = :timeline',
          ConditionExpression: '#status = :pending AND holdExpiresAtEpoch <= :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':expired': 'EXPIRED',
            ':pending': 'PENDING_PAYMENT',
            ':now': now,
            ':nowEpoch': nowEpoch,
            ':timeline': nextTimeline,
          },
        },
      },
      ...roomNights.map((night) => ({
        Update: {
          TableName: tableName,
          Key: { PK: `ROOM#${night.roomId}`, SK: `NIGHT#${night.date}` },
          UpdateExpression:
            'SET #status = :released, updatedAt = :now REMOVE holdExpiresAtEpoch, #ttl',
          ConditionExpression:
            '#status = :held AND bookingId = :bookingId AND holdExpiresAtEpoch <= :nowEpoch',
          ExpressionAttributeNames: { '#status': 'status', '#ttl': 'ttl' },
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
      await sendDynamoCommand(new TransactWriteCommand({ TransactItems }));
      return true;
    } catch (error) {
      if (isConditionalFailure(error)) return false;
      throw error;
    }
  }

  async markPaymentFailed(bookingId, { attemptId, orderId, paymentId, failureCode, nowEpoch, timelineEvent }) {
    const isRazorpay = Boolean(orderId || paymentId);
    const current = await this.getBooking(bookingId);
    if (
      current?.status === 'PENDING_PAYMENT' &&
      current.paymentStatus === 'FAILED' &&
      (isRazorpay ? current.razorpayOrderId === orderId : current.paymentAttemptId === attemptId)
    ) {
      return current;
    }
    const nextTimeline = timelineEvent
      ? [...(Array.isArray(current?.timeline) ? current.timeline : []), timelineEvent]
      : undefined;
    try {
      const result = await sendDynamoCommand(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression: isRazorpay
            ? `SET paymentStatus = :failed, razorpayPaymentId = :paymentId, razorpayTransactionId = :paymentId, paymentFailureCode = :failureCode, updatedAt = :now${nextTimeline ? ', timeline = :timeline' : ''}`
            : `SET paymentStatus = :failed, paymentFailureCode = :failureCode, updatedAt = :now${nextTimeline ? ', timeline = :timeline' : ''}`,
          ConditionExpression: isRazorpay
            ? '#status = :pending AND razorpayOrderId = :orderId AND holdExpiresAtEpoch > :nowEpoch AND paymentStatus <> :captured'
            : `#status = :pending AND ${attemptId ? 'paymentAttemptId = :attemptId AND ' : ''}holdExpiresAtEpoch > :nowEpoch AND paymentStatus <> :simulated`,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':failed': 'FAILED',
            ':failureCode': failureCode || 'PAYMENT_FAILED',
            ':now': new Date(nowEpoch * 1000).toISOString(),
            ':pending': 'PENDING_PAYMENT',
            ':nowEpoch': nowEpoch,
            ...(isRazorpay
              ? {
                  ':paymentId': paymentId,
                  ':orderId': orderId,
                  ':captured': 'CAPTURED',
                }
              : {
                  ':simulated': 'SIMULATED',
                  ...(attemptId ? { ':attemptId': attemptId } : {}),
                }),
            ...(nextTimeline ? { ':timeline': nextTimeline } : {}),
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

  async recordLatePaymentCapture(bookingId, { orderId, paymentId, capturedAt }) {
    try {
      await sendDynamoCommand(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression:
            'SET paymentStatus = :captured, razorpayPaymentId = :paymentId, razorpayTransactionId = :paymentId, paymentCapturedAt = :capturedAt, updatedAt = :capturedAt',
          ConditionExpression:
            '((#status = :expired OR #status = :cancelled) AND razorpayOrderId = :orderId) OR (paymentStatus = :captured AND razorpayPaymentId = :paymentId)',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':captured': 'CAPTURED',
            ':paymentId': paymentId,
            ':capturedAt': capturedAt,
            ':expired': 'EXPIRED',
            ':cancelled': 'CANCELLED',
            ':orderId': orderId,
          },
        })
      );
      return true;
    } catch (error) {
      if (isConditionalFailure(error)) return false;
      throw error;
    }
  }

  async hasWebhookEvent(eventId) {
    const result = await sendDynamoCommand(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `RAZORPAY_EVENT#${eventId}`, SK: 'META' },
        ConsistentRead: true,
      })
    );
    return Boolean(result.Item);
  }

  async recordWebhookEvent(eventId, details) {
    const nowEpoch = Math.floor(Date.now() / 1000);
    try {
      await sendDynamoCommand(
        new PutCommand({
          TableName: tableName,
          Item: {
            ...details,
            PK: `RAZORPAY_EVENT#${eventId}`,
            SK: 'META',
            ttl: nowEpoch + 90 * 24 * 60 * 60,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        })
      );
      return true;
    } catch (error) {
      if (isConditionalFailure(error)) return false;
      throw error;
    }
  }

  async getBooking(bookingId) {
    const result = await sendDynamoCommand(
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

  async listAdminBookings({
    filters = {},
    sortBy = 'createdAt',
    sortDirection = 'desc',
    limit = 25,
    cursor,
  } = {}) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (decoded && (decoded.sortBy !== sortBy || decoded.sortDirection !== sortDirection)) {
      throw new AppError(400, 'Pagination cursor does not match the current sort.', 'PAGINATION_CURSOR_INVALID');
    }
    const offset = decoded?.offset ?? 0;
    if (!Number.isInteger(offset) || offset < 0) {
      throw new AppError(400, 'Invalid pagination cursor.', 'PAGINATION_CURSOR_INVALID');
    }

    const useGuestIndex = Boolean(filters.userId);
    const pkName = useGuestIndex ? 'GSI1PK' : 'GSI2PK';
    const skName = useGuestIndex ? 'GSI1SK' : 'GSI2SK';
    const pkValue = useGuestIndex ? `USER#${filters.userId}` : 'BOOKINGS';
    const indexName = useGuestIndex ? guestBookingsIndex : adminBookingsIndex;

    let keyCondition = `${pkName} = :pk`;
    const exprValues = { ':pk': pkValue };
    if (filters.createdFrom && filters.createdTo) {
      keyCondition += ` AND ${skName} BETWEEN :createdFrom AND :createdTo`;
      exprValues[':createdFrom'] = filters.createdFrom;
      exprValues[':createdTo'] = `${filters.createdTo}~`;
    } else if (filters.createdFrom) {
      keyCondition += ` AND ${skName} >= :createdFrom`;
      exprValues[':createdFrom'] = filters.createdFrom;
    } else if (filters.createdTo) {
      keyCondition += ` AND ${skName} <= :createdTo`;
      exprValues[':createdTo'] = `${filters.createdTo}~`;
    }

    const hasSecondaryFilters = Boolean(
      filters.status ||
        filters.paymentStatus ||
        filters.roomId ||
        filters.checkInFrom ||
        filters.checkInTo ||
        filters.checkOutFrom ||
        filters.checkOutTo ||
        filters.search
    );

    if (sortBy === 'createdAt' && !hasSecondaryFilters) {
      const result = await sendDynamoCommand(
        new QueryCommand({
          TableName: tableName,
          IndexName: indexName,
          KeyConditionExpression: keyCondition,
          ExpressionAttributeValues: exprValues,
          ScanIndexForward: sortDirection === 'asc',
          Limit: limit,
          ...(decoded?.ddbKey ? { ExclusiveStartKey: decoded.ddbKey } : {}),
        })
      );
      const hasNextPage = Boolean(result.LastEvaluatedKey);
      return {
        bookings: result.Items || [],
        page: {
          limit,
          hasNextPage,
          nextCursor: hasNextPage
            ? encodeCursor({ sortBy, sortDirection, ddbKey: result.LastEvaluatedKey })
            : null,
          sortBy,
          sortDirection,
        },
      };
    }

    const maxPagesPerWindow = 10;
    const windowKey = decoded?.windowKey;
    let ExclusiveStartKey = windowKey;
    const collected = [];
    let pages = 0;
    do {
      const result = await sendDynamoCommand(
        new QueryCommand({
          TableName: tableName,
          IndexName: indexName,
          KeyConditionExpression: keyCondition,
          ExpressionAttributeValues: exprValues,
          ScanIndexForward: sortBy === 'createdAt' ? sortDirection === 'asc' : false,
          Limit: pageSize,
          ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
        })
      );
      for (const item of result.Items || []) {
        if (matchesAdminBookingFilters(item, filters)) {
          collected.push(item);
        }
      }
      ExclusiveStartKey = result.LastEvaluatedKey;
      pages += 1;
      if (sortBy === 'createdAt' && collected.length >= offset + limit) {
        break;
      }
    } while (ExclusiveStartKey && pages < maxPagesPerWindow);

    if (sortBy !== 'createdAt') {
      collected.sort((a, b) => compareAdminBookings(a, b, sortBy, sortDirection));
    }

    const bookings = collected.slice(offset, offset + limit);
    let nextCursor = null;
    if (offset + limit < collected.length) {
      nextCursor = encodeCursor({ sortBy, sortDirection, windowKey, offset: offset + limit });
    } else if (ExclusiveStartKey) {
      nextCursor = encodeCursor({
        sortBy,
        sortDirection,
        windowKey: ExclusiveStartKey,
        offset: 0,
      });
    }

    return {
      bookings,
      page: {
        limit,
        hasNextPage: Boolean(nextCursor),
        nextCursor,
        sortBy,
        sortDirection,
      },
    };
  }

  async listBookingsWindow({ maxItems = 1000 } = {}) {
    const items = [];
    let ExclusiveStartKey;
    do {
      const remaining = maxItems - items.length;
      if (remaining <= 0) break;
      const result = await sendDynamoCommand(
        new QueryCommand({
          TableName: tableName,
          IndexName: adminBookingsIndex,
          KeyConditionExpression: 'GSI2PK = :bookings',
          ExpressionAttributeValues: { ':bookings': 'BOOKINGS' },
          ScanIndexForward: false,
          Limit: Math.min(pageSize, remaining),
          ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
        })
      );
      items.push(...(result.Items || []));
      ExclusiveStartKey = result.LastEvaluatedKey;
    } while (ExclusiveStartKey && items.length < maxItems);
    return items;
  }

  async appendAuditLog(entry) {
    const item = {
      ...entry,
      PK: `AUDIT#${entry.entityType}#${entry.entityId}`,
      SK: `${entry.createdAt}#${entry.auditId}`,
      GSI2PK: 'AUDIT_LOGS',
      GSI2SK: `${entry.createdAt}#${entry.auditId}`,
      ...(entry.actorUserId
        ? {
            GSI3PK: `AUDIT_ACTOR#${entry.actorUserId}`,
            GSI3SK: `${entry.createdAt}#${entry.auditId}`,
          }
        : {}),
    };
    await sendDynamoCommand(
      new PutCommand({
        TableName: tableName,
        Item: item,
        ConditionExpression: 'attribute_not_exists(PK) OR attribute_not_exists(SK)',
      })
    );
    return entry;
  }

  async listAuditLogs({ entityType, entityId, actorUserId, action, from, to, limit = 50, cursor } = {}) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    const offset = decoded?.offset ?? 0;
    if (!Number.isInteger(offset) || offset < 0) {
      throw new AppError(400, 'Invalid pagination cursor.', 'PAGINATION_CURSOR_INVALID');
    }

    let queryParams;
    let skAttr = 'GSI2SK';
    if (entityType && entityId) {
      skAttr = 'SK';
      queryParams = {
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': `AUDIT#${entityType}#${entityId}` },
      };
    } else if (actorUserId) {
      skAttr = 'GSI3SK';
      queryParams = {
        TableName: tableName,
        IndexName: environment.dynamodb.paymentOrdersIndex || 'GSI3',
        KeyConditionExpression: 'GSI3PK = :pk',
        ExpressionAttributeValues: { ':pk': `AUDIT_ACTOR#${actorUserId}` },
      };
    } else {
      queryParams = {
        TableName: tableName,
        IndexName: adminBookingsIndex,
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: { ':pk': 'AUDIT_LOGS' },
      };
    }

    if (from && to) {
      queryParams.KeyConditionExpression += ` AND ${skAttr} BETWEEN :from AND :to`;
      queryParams.ExpressionAttributeValues[':from'] = from;
      queryParams.ExpressionAttributeValues[':to'] = `${to}~`;
    } else if (from) {
      queryParams.KeyConditionExpression += ` AND ${skAttr} >= :from`;
      queryParams.ExpressionAttributeValues[':from'] = from;
    } else if (to) {
      queryParams.KeyConditionExpression += ` AND ${skAttr} <= :to`;
      queryParams.ExpressionAttributeValues[':to'] = `${to}~`;
    }

    const maxPagesPerWindow = 10;
    const windowKey = decoded?.windowKey;
    let ExclusiveStartKey = windowKey;
    const collected = [];
    let pages = 0;
    do {
      const result = await sendDynamoCommand(
        new QueryCommand({
          ...queryParams,
          ScanIndexForward: false,
          Limit: pageSize,
          ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
        })
      );
      for (const item of result.Items || []) {
        if (entityType && item.entityType !== entityType) continue;
        if (entityId && item.entityId !== entityId) continue;
        if (action && item.action !== action) continue;
        collected.push(item);
      }
      ExclusiveStartKey = result.LastEvaluatedKey;
      pages += 1;
      if (collected.length >= offset + limit) break;
    } while (ExclusiveStartKey && pages < maxPagesPerWindow);

    const logs = collected.slice(offset, offset + limit);
    let nextCursor = null;
    if (offset + limit < collected.length) {
      nextCursor = encodeCursor({ windowKey, offset: offset + limit });
    } else if (ExclusiveStartKey) {
      nextCursor = encodeCursor({ windowKey: ExclusiveStartKey, offset: 0 });
    }

    return {
      logs,
      page: {
        limit,
        hasNextPage: Boolean(nextCursor),
        nextCursor,
      },
    };
  }

  async cancelBooking(bookingId, nights, expectedStatus = 'CONFIRMED', cancellationPatch = {}) {
    const now = cancellationPatch.updatedAt || new Date().toISOString();
    const expectedReservationStatus = expectedStatus === 'PENDING_PAYMENT' ? 'HELD' : 'ACTIVE';
    const extraSet = [
      ...(cancellationPatch.cancellation ? ['cancellation = :cancellation'] : []),
      ...(cancellationPatch.timeline ? ['timeline = :timeline'] : []),
    ];
    const TransactItems = [
      {
        Update: {
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression: `SET #status = :cancelled, updatedAt = :now${extraSet.length ? `, ${extraSet.join(', ')}` : ''}`,
          ConditionExpression:
            expectedStatus === 'PENDING_PAYMENT'
              ? '#status = :expected AND holdExpiresAtEpoch > :nowEpoch'
              : '#status = :expected',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':cancelled': 'CANCELLED',
            ':expected': expectedStatus,
            ':now': now,
            ...(cancellationPatch.cancellation ? { ':cancellation': cancellationPatch.cancellation } : {}),
            ...(cancellationPatch.timeline ? { ':timeline': cancellationPatch.timeline } : {}),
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
          UpdateExpression: 'SET #status = :released, updatedAt = :now REMOVE holdExpiresAtEpoch, #ttl',
          ConditionExpression: '#status = :expected AND bookingId = :bookingId',
          ExpressionAttributeNames: { '#status': 'status', '#ttl': 'ttl' },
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
      await sendDynamoCommand(new TransactWriteCommand({ TransactItems }));
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The booking changed and could not be cancelled. Reload and try again.', 'BOOKING_CONFLICT');
      }
      throw error;
    }
    return this.getBooking(bookingId);
  }

  async modifyBooking(
    bookingId,
    {
      expectedUpdatedAt,
      updatedBooking,
      nightsToRelease = [],
      nightsToReserve = [],
      nowEpoch = Math.floor(Date.now() / 1000),
    }
  ) {
    const nowIso = updatedBooking.updatedAt || new Date(nowEpoch * 1000).toISOString();
    const targetReservationStatus = updatedBooking.status === 'PENDING_PAYMENT' ? 'HELD' : 'ACTIVE';
    const roomIdsToReserve = [...new Set(nightsToReserve.map((night) => night.roomId))];

    const TransactItems = [
      ...roomIdsToReserve.map((roomId) => ({
        ConditionCheck: {
          TableName: tableName,
          Key: { PK: `ROOM#${roomId}`, SK: 'META' },
          ConditionExpression: '#status = :active',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':active': 'ACTIVE' },
        },
      })),
      {
        Put: {
          TableName: tableName,
          Item: {
            ...updatedBooking,
            PK: `BOOKING#${bookingId}`,
            SK: 'META',
            GSI1PK: `USER#${updatedBooking.userId || updatedBooking.userSub}`,
            GSI1SK: `${updatedBooking.createdAt}#${bookingId}`,
            GSI2PK: 'BOOKINGS',
            GSI2SK: `${updatedBooking.createdAt}#${bookingId}`,
          },
          ConditionExpression: 'attribute_exists(PK) AND updatedAt = :expectedUpdatedAt',
          ExpressionAttributeValues: {
            ':expectedUpdatedAt': expectedUpdatedAt,
          },
        },
      },
      ...nightsToRelease.map((night) => ({
        Update: {
          TableName: tableName,
          Key: { PK: `ROOM#${night.roomId}`, SK: `NIGHT#${night.date}` },
          UpdateExpression: 'SET #status = :released, updatedAt = :now REMOVE holdExpiresAtEpoch, #ttl',
          ConditionExpression: 'bookingId = :bookingId AND (#status = :held OR #status = :active)',
          ExpressionAttributeNames: { '#status': 'status', '#ttl': 'ttl' },
          ExpressionAttributeValues: {
            ':released': 'RELEASED',
            ':held': 'HELD',
            ':active': 'ACTIVE',
            ':bookingId': bookingId,
            ':now': nowIso,
          },
        },
      })),
      ...nightsToReserve.map((night) => ({
        Put: {
          TableName: tableName,
          Item: {
            PK: `ROOM#${night.roomId}`,
            SK: `NIGHT#${night.date}`,
            bookingId,
            status: targetReservationStatus,
            ...(targetReservationStatus === 'HELD'
              ? { holdExpiresAtEpoch: updatedBooking.holdExpiresAtEpoch }
              : {}),
            updatedAt: nowIso,
          },
          ConditionExpression: 'attribute_not_exists(PK) OR #status = :released',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':released': 'RELEASED' },
        },
      })),
    ];

    if (TransactItems.length > 100) {
      throw new AppError(
        400,
        'The modified reservation exceeds the maximum single-transaction limit.',
        'RESERVATION_LIMIT_EXCEEDED'
      );
    }

    try {
      await sendDynamoCommand(new TransactWriteCommand({ TransactItems }));
      return this.getBooking(bookingId);
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(
          409,
          'One or more selected rooms are unavailable or the booking changed.',
          'ROOM_UNAVAILABLE'
        );
      }
      throw error;
    }
  }

  async updateBookingFields(bookingId, updates = {}) {
    const entries = Object.entries(updates).filter(([key]) => !['PK', 'SK', 'bookingId'].includes(key));
    if (entries.length === 0) return this.getBooking(bookingId);

    const exprNames = {};
    const exprValues = {};
    const setClauses = [];
    entries.forEach(([key, value], index) => {
      const nameAlias = `#u${index}`;
      const valueAlias = `:u${index}`;
      exprNames[nameAlias] = key;
      exprValues[valueAlias] = value;
      setClauses.push(`${nameAlias} = ${valueAlias}`);
    });

    const result = await sendDynamoCommand(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
        UpdateExpression: `SET ${setClauses.join(', ')}`,
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeNames: exprNames,
        ExpressionAttributeValues: exprValues,
        ReturnValues: 'ALL_NEW',
      })
    );
    return result.Attributes;
  }

  async setBookingStatus(bookingId, status) {
    const result = await sendDynamoCommand(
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

  async transitionBookingStatus(bookingId, { expectedStatus, expectedUpdatedAt, nextStatus, patch = {} }) {
    const now = patch.updatedAt || new Date().toISOString();
    const updateFields = { ...patch, updatedAt: now };
    const exprNames = { '#status': 'status' };
    const exprValues = {
      ':nextStatus': nextStatus,
      ':expectedStatus': expectedStatus,
    };
    const setClauses = ['#status = :nextStatus'];
    let idx = 0;
    for (const [key, value] of Object.entries(updateFields)) {
      if (key === 'status') continue;
      idx += 1;
      const nameAlias = `#f${idx}`;
      const valueAlias = `:v${idx}`;
      exprNames[nameAlias] = key;
      exprValues[valueAlias] = value;
      setClauses.push(`${nameAlias} = ${valueAlias}`);
    }
    let condition = '#status = :expectedStatus';
    if (expectedUpdatedAt) {
      condition += ' AND updatedAt = :expectedUpdatedAt';
      exprValues[':expectedUpdatedAt'] = expectedUpdatedAt;
    }

    try {
      const result = await sendDynamoCommand(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression: `SET ${setClauses.join(', ')}`,
          ConditionExpression: condition,
          ExpressionAttributeNames: exprNames,
          ExpressionAttributeValues: exprValues,
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The booking changed and could not be updated. Reload and try again.', 'BOOKING_CONFLICT');
      }
      throw error;
    }
  }

  async cancelAdminBooking(bookingId, { expectedStatus, expectedUpdatedAt, nightsToRelease = [], cancellation }) {
    const now = cancellation?.at || new Date().toISOString();
    const expectedReservationStatus = expectedStatus === 'PENDING_PAYMENT' ? 'HELD' : 'ACTIVE';
    const conditionParts = ['#status = :expectedStatus'];
    const exprValues = {
      ':cancelled': 'CANCELLED',
      ':expectedStatus': expectedStatus,
      ':cancellation': cancellation,
      ':now': now,
    };
    if (expectedUpdatedAt) {
      conditionParts.push('updatedAt = :expectedUpdatedAt');
      exprValues[':expectedUpdatedAt'] = expectedUpdatedAt;
    }

    const TransactItems = [
      {
        Update: {
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression: 'SET #status = :cancelled, cancellation = :cancellation, updatedAt = :now',
          ConditionExpression: conditionParts.join(' AND '),
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: exprValues,
        },
      },
      ...nightsToRelease.map((night) => ({
        Update: {
          TableName: tableName,
          Key: {
            PK: `ROOM#${night.roomId}`,
            SK: `NIGHT#${night.date}`,
          },
          UpdateExpression: 'SET #status = :released, updatedAt = :now REMOVE holdExpiresAtEpoch, #ttl',
          ConditionExpression: '#status = :expected AND bookingId = :bookingId',
          ExpressionAttributeNames: { '#status': 'status', '#ttl': 'ttl' },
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
      await sendDynamoCommand(new TransactWriteCommand({ TransactItems }));
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The booking changed and could not be cancelled. Reload and try again.', 'BOOKING_CONFLICT');
      }
      throw error;
    }
    return this.getBooking(bookingId);
  }

  async beginRefund(bookingId, { expectedUpdatedAt, idempotencyKey, amountPaise, reason, actorUserId, requestedAt }) {
    const current = await this.getBooking(bookingId);
    if (!current) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    const existingHistory = current.refund?.history || [];
    if (existingHistory.some((item) => item.idempotencyKey === idempotencyKey && item.status === 'PROCESSED')) {
      return { alreadyProcessed: true, booking: current };
    }
    const nextStatus = current.status === 'CANCELLED' ? 'CANCELLED' : 'REFUND_PENDING';
    const refundPending = {
      idempotencyKey,
      amountPaise,
      reason,
      actorUserId,
      requestedAt,
      previousStatus: current.status,
      previousPaymentStatus: current.paymentStatus,
    };
    try {
      const result = await sendDynamoCommand(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
          UpdateExpression:
            'SET #status = :nextStatus, paymentStatus = :refundPendingStatus, refundPending = :refundPending, updatedAt = :now',
          ConditionExpression:
            'attribute_exists(PK) AND paymentStatus <> :refundPendingStatus' +
            (expectedUpdatedAt ? ' AND updatedAt = :expectedUpdatedAt' : ''),
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':nextStatus': nextStatus,
            ':refundPendingStatus': 'REFUND_PENDING',
            ':refundPending': refundPending,
            ':now': requestedAt,
            ...(expectedUpdatedAt ? { ':expectedUpdatedAt': expectedUpdatedAt } : {}),
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return { alreadyProcessed: false, booking: result.Attributes };
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The booking changed or a refund is already in progress.', 'BOOKING_CONFLICT');
      }
      throw error;
    }
  }

  async completeRefund(
    bookingId,
    {
      idempotencyKey,
      providerRefundId,
      provider,
      amountPaise,
      totalRefundedPaise,
      nextStatus,
      nextPaymentStatus,
      reason,
      actorUserId,
      processedAt,
    }
  ) {
    const current = await this.getBooking(bookingId);
    if (!current) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    const prevRefund = current.refund || { totalRefundedPaise: 0, history: [] };
    const refund = {
      latestRefundId: providerRefundId,
      latestAmountPaise: amountPaise,
      totalRefundedPaise,
      status: nextPaymentStatus,
      reason,
      actorUserId,
      processedAt,
      history: [
        ...(prevRefund.history || []),
        {
          idempotencyKey,
          providerRefundId,
          provider,
          amountPaise,
          status: 'PROCESSED',
          reason,
          actorUserId,
          processedAt,
        },
      ],
    };
    const result = await sendDynamoCommand(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
        UpdateExpression:
          'SET #status = :nextStatus, paymentStatus = :nextPaymentStatus, refund = :refund, updatedAt = :now REMOVE refundPending',
        ConditionExpression: 'paymentStatus = :refundPendingStatus',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':nextStatus': nextStatus,
          ':nextPaymentStatus': nextPaymentStatus,
          ':refund': refund,
          ':now': processedAt,
          ':refundPendingStatus': 'REFUND_PENDING',
        },
        ReturnValues: 'ALL_NEW',
      })
    );
    return result.Attributes;
  }

  async failRefund(
    bookingId,
    { idempotencyKey, failureCode, failureMessage, restoreStatus, restorePaymentStatus, failedAt }
  ) {
    const current = await this.getBooking(bookingId);
    if (!current) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    const prevRefund = current.refund || { totalRefundedPaise: 0, history: [] };
    const refund = {
      ...prevRefund,
      lastFailure: {
        idempotencyKey,
        code: failureCode || 'REFUND_PROVIDER_FAILED',
        message: failureMessage || 'Refund provider failed.',
        failedAt,
      },
      history: [
        ...(prevRefund.history || []),
        {
          idempotencyKey,
          status: 'FAILED',
          failureCode: failureCode || 'REFUND_PROVIDER_FAILED',
          failureMessage: failureMessage || 'Refund provider failed.',
          failedAt,
        },
      ],
    };
    const result = await sendDynamoCommand(
      new UpdateCommand({
        TableName: tableName,
        Key: { PK: `BOOKING#${bookingId}`, SK: 'META' },
        UpdateExpression:
          'SET #status = :restoreStatus, paymentStatus = :restorePaymentStatus, refund = :refund, updatedAt = :now REMOVE refundPending',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':restoreStatus': restoreStatus,
          ':restorePaymentStatus': restorePaymentStatus,
          ':refund': refund,
          ':now': failedAt,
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
      const existingEmail = await sendDynamoCommand(
        new GetCommand({ TableName: tableName, Key: { PK: emailKey, SK: 'CONTACT' } })
      );
      if (existingEmail.Item) {
        throw new AppError(409, 'An account already uses this email address.', 'EMAIL_ALREADY_REGISTERED');
      }
    }
    if (phoneKey) {
      const existingPhone = await sendDynamoCommand(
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
          Item: {
            ...user,
            PK: `USER#${user.userId}`,
            SK: 'META',
            GSI2PK: 'USERS',
            GSI2SK: `${user.createdAt || new Date().toISOString()}#${user.userId}`,
          },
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
      await sendDynamoCommand(new TransactWriteCommand({ TransactItems }));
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
    const result = await sendDynamoCommand(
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
    const result = await sendDynamoCommand(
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
    const result = await sendDynamoCommand(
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
      await sendDynamoCommand(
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
    const result = await sendDynamoCommand(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `OTP#${userId}`, SK: `${purpose}#${channel}` },
        ConsistentRead: true,
      })
    );
    return result.Item || null;
  }

  async getTestOtpChallenge(destinationHash) {
    const result = await sendDynamoCommand(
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
      await sendDynamoCommand(new PutCommand(input));
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The test OTP changed. Request a new code.', 'TEST_OTP_CONFLICT');
      }
      throw error;
    }
  }

  async restoreTestOtpChallenge(challenge, expectedChallengeId) {
    try {
      await sendDynamoCommand(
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
      await sendDynamoCommand(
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
      const result = await sendDynamoCommand(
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
      const result = await sendDynamoCommand(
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
      const result = await sendDynamoCommand(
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
      await sendDynamoCommand(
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
      await sendDynamoCommand(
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
      const result = await sendDynamoCommand(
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
      await sendDynamoCommand(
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
      await sendDynamoCommand(new TransactWriteCommand({ TransactItems }));
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'That contact detail is already in use or the verification has expired.', 'CONTACT_CHANGE_CONFLICT');
      }
      throw error;
    }
    return this.getUserById(userId);
  }

  async createSession(session) {
    await sendDynamoCommand(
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
    const result = await sendDynamoCommand(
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
      const result = await sendDynamoCommand(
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
      await sendDynamoCommand(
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
    const result = await sendDynamoCommand(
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
    await sendDynamoCommand(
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
      await sendDynamoCommand(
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

  async setUserAccountStatus(userId, accountStatus, expectedUpdatedAt) {
    try {
      const result = await sendDynamoCommand(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `USER#${userId}`, SK: 'META' },
          UpdateExpression:
            'SET accountStatus = :status, updatedAt = :now, authVersion = if_not_exists(authVersion, :zero) + :one',
          ConditionExpression:
            'attribute_exists(PK)' + (expectedUpdatedAt ? ' AND updatedAt = :expectedUpdatedAt' : ''),
          ExpressionAttributeValues: {
            ':status': accountStatus,
            ':now': new Date().toISOString(),
            ':zero': 0,
            ':one': 1,
            ...(expectedUpdatedAt ? { ':expectedUpdatedAt': expectedUpdatedAt } : {}),
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return result.Attributes;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(409, 'The user account changed. Reload and try again.', 'USER_CONFLICT');
      }
      throw error;
    }
  }

  async listGuests({ search, role, accountStatus, sortBy = 'createdAt', sortDirection = 'desc', limit = 25, cursor } = {}) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (decoded && (decoded.sortBy !== sortBy || decoded.sortDirection !== sortDirection)) {
      throw new AppError(400, 'Pagination cursor does not match the current sort.', 'PAGINATION_CURSOR_INVALID');
    }
    const offset = decoded?.offset ?? 0;
    if (!Number.isInteger(offset) || offset < 0) {
      throw new AppError(400, 'Invalid pagination cursor.', 'PAGINATION_CURSOR_INVALID');
    }

    const needle = search ? search.toLowerCase() : '';
    const maxPagesPerWindow = 10;
    const windowKey = decoded?.windowKey;
    let ExclusiveStartKey = windowKey;
    const collected = [];
    let pages = 0;

    do {
      const result = await sendDynamoCommand(
        new QueryCommand({
          TableName: tableName,
          IndexName: adminBookingsIndex,
          KeyConditionExpression: 'GSI2PK = :users',
          ExpressionAttributeValues: { ':users': 'USERS' },
          ScanIndexForward: sortBy === 'createdAt' ? sortDirection === 'asc' : false,
          Limit: pageSize,
          ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
        })
      );
      for (const user of result.Items || []) {
        if (role && user.role !== role) continue;
        if (accountStatus && user.accountStatus !== accountStatus) continue;
        if (needle) {
          const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');
          const haystack = [user.userId, fullName, user.email, user.phoneNumber]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(needle)) continue;
        }
        collected.push(user);
      }
      ExclusiveStartKey = result.LastEvaluatedKey;
      pages += 1;
      if (sortBy === 'createdAt' && collected.length >= offset + limit) break;
    } while (ExclusiveStartKey && pages < maxPagesPerWindow);

    if (sortBy !== 'createdAt') {
      collected.sort((a, b) => {
        let cmp;
        if (sortBy === 'name') {
          const aName = [a.firstName, a.lastName].filter(Boolean).join(' ').toLowerCase();
          const bName = [b.firstName, b.lastName].filter(Boolean).join(' ').toLowerCase();
          cmp = aName.localeCompare(bName);
        } else {
          cmp = (a.email || '').toLowerCase().localeCompare((b.email || '').toLowerCase());
        }
        if (cmp === 0) cmp = String(a.userId).localeCompare(String(b.userId));
        return sortDirection === 'desc' ? -cmp : cmp;
      });
    }

    const guests = collected.slice(offset, offset + limit);
    let nextCursor = null;
    if (offset + limit < collected.length) {
      nextCursor = encodeCursor({ sortBy, sortDirection, windowKey, offset: offset + limit });
    } else if (ExclusiveStartKey) {
      nextCursor = encodeCursor({ sortBy, sortDirection, windowKey: ExclusiveStartKey, offset: 0 });
    }

    return {
      guests,
      page: { limit, hasNextPage: Boolean(nextCursor), nextCursor, sortBy, sortDirection },
    };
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
      const result = await sendDynamoCommand(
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

  // --- Editorial Content Methods ---

  async listContent({ contentType, status, limit = 50, cursor } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const decoded = cursor ? decodeCursor(cursor) : null;

    if (contentType) {
      if (!CONTENT_TYPES.includes(contentType)) {
        throw new AppError(400, 'Unsupported editorial content type.', 'INVALID_CONTENT_TYPE');
      }
      const params = {
        TableName: tableName,
        IndexName: roomsIndex,
        Limit: safeLimit,
        ...(decoded?.exclusiveStartKey ? { ExclusiveStartKey: decoded.exclusiveStartKey } : {}),
        ...(status
          ? {
            KeyConditionExpression: 'GSI1PK = :pk AND begins_with(GSI1SK, :statusPrefix)',
            ExpressionAttributeValues: {
              ':pk': `CONTENT#${contentType}`,
              ':statusPrefix': `${status}#`,
            },
          }
          : {
            KeyConditionExpression: 'GSI1PK = :pk',
            ExpressionAttributeValues: {
              ':pk': `CONTENT#${contentType}`,
            },
          }),
      };

      const result = await sendDynamoCommand(new QueryCommand(params));
      const items = (result.Items || []).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const nextCursor = result.LastEvaluatedKey
        ? encodeCursor({ exclusiveStartKey: result.LastEvaluatedKey })
        : null;
      return {
        items,
        page: {
          limit: safeLimit,
          hasNextPage: Boolean(nextCursor),
          nextCursor,
        },
      };
    }

    // Query all content types via GSI1 (never a table Scan)
    const offset = decoded?.offset || 0;
    const perTypeResults = await Promise.all(
      CONTENT_TYPES.map((type) =>
        queryAll({
          TableName: tableName,
          IndexName: roomsIndex,
          ...(status
            ? {
              KeyConditionExpression: 'GSI1PK = :pk AND begins_with(GSI1SK, :statusPrefix)',
              ExpressionAttributeValues: {
                ':pk': `CONTENT#${type}`,
                ':statusPrefix': `${status}#`,
              },
            }
            : {
              KeyConditionExpression: 'GSI1PK = :pk',
              ExpressionAttributeValues: {
                ':pk': `CONTENT#${type}`,
              },
            }),
        })
      )
    );
    const merged = perTypeResults.flat().sort((a, b) => {
      const timeDiff = String(b.updatedAt).localeCompare(String(a.updatedAt));
      if (timeDiff !== 0) return timeDiff;
      return String(a.contentId).localeCompare(String(b.contentId));
    });
    const pageItems = merged.slice(offset, offset + safeLimit);
    const hasNextPage = offset + safeLimit < merged.length;
    const nextCursor = hasNextPage ? encodeCursor({ offset: offset + safeLimit }) : null;
    return {
      items: pageItems,
      page: {
        limit: safeLimit,
        hasNextPage,
        nextCursor,
        total: merged.length,
      },
    };
  }

  async getContent(contentType, contentId) {
    const result = await sendDynamoCommand(
      new GetCommand({
        TableName: tableName,
        Key: contentKey(contentType, contentId),
      })
    );
    return result.Item || null;
  }

  async getContentBySlug(contentType, slug) {
    const lockResult = await sendDynamoCommand(
      new GetCommand({
        TableName: tableName,
        Key: contentSlugKey(contentType, slug),
      })
    );
    if (!lockResult.Item?.contentId) return null;
    return this.getContent(contentType, lockResult.Item.contentId);
  }

  async createContent(item) {
    const cleanItem = stripUndefined({
      ...item,
      ...contentKey(item.contentType, item.contentId),
      ...contentGsiKeys(item),
    });
    const slugLock = stripUndefined({
      ...contentSlugKey(item.contentType, item.slug),
      contentType: item.contentType,
      contentId: item.contentId,
      slug: item.slug,
      createdAt: item.createdAt,
    });

    try {
      await sendDynamoCommand(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: tableName,
                Item: cleanItem,
                ConditionExpression: 'attribute_not_exists(PK)',
              },
            },
            {
              Put: {
                TableName: tableName,
                Item: slugLock,
                ConditionExpression: 'attribute_not_exists(PK)',
              },
            },
          ],
        })
      );
      return cleanItem;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(
          409,
          `Editorial content ID or slug "${item.slug}" already exists.`,
          'CONTENT_CONFLICT'
        );
      }
      throw error;
    }
  }

  async updateContent(item, { previousSlug, expectedVersion, expectedUpdatedAt } = {}) {
    const cleanItem = stripUndefined({
      ...item,
      ...contentKey(item.contentType, item.contentId),
      ...contentGsiKeys(item),
    });

    const conditions = ['attribute_exists(PK)'];
    const names = {};
    const values = {};
    if (expectedVersion !== undefined) {
      conditions.push('#version = :expectedVersion');
      names['#version'] = 'version';
      values[':expectedVersion'] = expectedVersion;
    }
    if (expectedUpdatedAt !== undefined) {
      conditions.push('updatedAt = :expectedUpdatedAt');
      values[':expectedUpdatedAt'] = expectedUpdatedAt;
    }

    const putParams = {
      TableName: tableName,
      Item: cleanItem,
      ConditionExpression: conditions.join(' AND '),
      ...(Object.keys(names).length ? { ExpressionAttributeNames: names } : {}),
      ...(Object.keys(values).length ? { ExpressionAttributeValues: values } : {}),
    };

    try {
      if (previousSlug && previousSlug !== item.slug) {
        await sendDynamoCommand(
          new TransactWriteCommand({
            TransactItems: [
              { Put: putParams },
              {
                Put: {
                  TableName: tableName,
                  Item: stripUndefined({
                    ...contentSlugKey(item.contentType, item.slug),
                    contentType: item.contentType,
                    contentId: item.contentId,
                    slug: item.slug,
                    createdAt: item.updatedAt,
                  }),
                  ConditionExpression: 'attribute_not_exists(PK)',
                },
              },
              {
                Delete: {
                  TableName: tableName,
                  Key: contentSlugKey(item.contentType, previousSlug),
                },
              },
            ],
          })
        );
      } else {
        await sendDynamoCommand(new PutCommand(putParams));
      }
      return cleanItem;
    } catch (error) {
      if (isConditionalFailure(error)) {
        throw new AppError(
          409,
          'Content was modified by another editor or the slug is already in use.',
          'CONTENT_CONFLICT'
        );
      }
      throw error;
    }
  }

  async _transitionContentStatus(
    contentType,
    contentId,
    nextStatus,
    { expectedVersion, expectedUpdatedAt, actorUserId } = {}
  ) {
    const current = await this.getContent(contentType, contentId);
    if (!current) {
      throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
    }
    const now = new Date().toISOString();
    const updated = stripUndefined({
      ...current,
      status: nextStatus,
      version: (current.version ?? 1) + 1,
      updatedAt: now,
      updatedBy: actorUserId || current.updatedBy || null,
      publishedAt: nextStatus === 'PUBLISHED' ? (current.publishedAt || now) : (current.publishedAt || null),
    });
    return this.updateContent(updated, {
      expectedVersion: expectedVersion ?? current.version,
      expectedUpdatedAt,
    });
  }

  async publishContent(contentType, contentId, options = {}) {
    return this._transitionContentStatus(contentType, contentId, 'PUBLISHED', options);
  }

  async unpublishContent(contentType, contentId, options = {}) {
    return this._transitionContentStatus(contentType, contentId, 'DRAFT', options);
  }

  async archiveContent(contentType, contentId, options = {}) {
    return this._transitionContentStatus(contentType, contentId, 'ARCHIVED', options);
  }

  async restoreContent(contentType, contentId, options = {}) {
    return this._transitionContentStatus(contentType, contentId, 'DRAFT', options);
  }

  async deleteContent(contentType, contentId) {
    const current = await this.getContent(contentType, contentId);
    if (!current) return false;

    const deleteItems = [
      {
        Delete: {
          TableName: tableName,
          Key: contentKey(contentType, contentId),
        },
      },
    ];
    if (current.slug) {
      deleteItems.push({
        Delete: {
          TableName: tableName,
          Key: contentSlugKey(contentType, current.slug),
        },
      });
    }
    await sendDynamoCommand(new TransactWriteCommand({ TransactItems: deleteItems }));

    const assetIds = [
      current.imageAsset?.assetId,
      current.heroImageAsset?.assetId,
      current.aboutImageAsset?.assetId,
      ...(current.secondaryImageAssets || []).map((asset) => asset.assetId),
    ].filter(Boolean);
    for (const assetId of assetIds) {
      await this.deleteContentAsset(assetId);
    }
    return true;
  }

  async deleteFacilities() {
    const items = await queryAll({
      TableName: tableName,
      IndexName: roomsIndex,
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: {
        ':pk': 'CONTENT#FACILITY',
      },
    });
    for (const item of items) {
      await this.deleteContent('FACILITY', item.contentId);
    }
    return items.length;
  }

  async listFacilities() {
    return queryAll({
      TableName: tableName,
      IndexName: roomsIndex,
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: {
        ':pk': 'CONTENT#FACILITY',
      },
    });
  }

  async getContentAsset(assetId) {
    const result = await sendDynamoCommand(
      new GetCommand({
        TableName: tableName,
        Key: { PK: `CONTENT_ASSET#${assetId}`, SK: 'META' },
      })
    );
    return result.Item || null;
  }

  async saveContentAsset(asset) {
    const cleanAsset = stripUndefined({
      ...asset,
      PK: `CONTENT_ASSET#${asset.assetId}`,
      SK: 'META',
      GSI1PK: `CONTENT_ASSET#${asset.ownerContentType}#${asset.ownerContentId}`,
      GSI1SK: `${asset.createdAt}#${asset.assetId}`,
    });
    await sendDynamoCommand(
      new PutCommand({
        TableName: tableName,
        Item: cleanAsset,
      })
    );
    return cleanAsset;
  }

  async deleteContentAsset(assetId) {
    await sendDynamoCommand(
      new DeleteCommand({
        TableName: tableName,
        Key: { PK: `CONTENT_ASSET#${assetId}`, SK: 'META' },
      })
    );
  }

  async attachContentAsset(contentType, contentId, asset, { field = 'image', actorUserId } = {}) {
    const current = await this.getContent(contentType, contentId);
    if (!current) {
      throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
    }
    await this.saveContentAsset(asset);
    const now = new Date().toISOString();
    const updated = {
      ...current,
      version: (current.version ?? 1) + 1,
      updatedAt: now,
      updatedBy: actorUserId || current.updatedBy || null,
    };
    if (field === 'heroImage') {
      updated.heroImageAsset = asset;
    } else if (field === 'aboutImage') {
      updated.aboutImageAsset = asset;
    } else if (field === 'secondaryImage') {
      updated.secondaryImageAssets = [...(current.secondaryImageAssets || []), asset];
    } else {
      updated.imageAsset = asset;
    }
    return this.updateContent(updated, { expectedVersion: current.version });
  }

  async detachContentAsset(contentType, contentId, assetId, { actorUserId } = {}) {
    const current = await this.getContent(contentType, contentId);
    if (!current) {
      throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
    }
    const now = new Date().toISOString();
    const updated = {
      ...current,
      version: (current.version ?? 1) + 1,
      updatedAt: now,
      updatedBy: actorUserId || current.updatedBy || null,
    };
    if (updated.imageAsset?.assetId === assetId) updated.imageAsset = null;
    if (updated.heroImageAsset?.assetId === assetId) updated.heroImageAsset = null;
    if (updated.aboutImageAsset?.assetId === assetId) updated.aboutImageAsset = null;
    if (Array.isArray(updated.secondaryImageAssets)) {
      updated.secondaryImageAssets = updated.secondaryImageAssets.filter((a) => a?.assetId !== assetId);
    }
    const saved = await this.updateContent(updated, { expectedVersion: current.version });
    await this.deleteContentAsset(assetId);
    return saved;
  }
}
