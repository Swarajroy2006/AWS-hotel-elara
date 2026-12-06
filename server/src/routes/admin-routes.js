import { Router } from "express";
import multer from "multer";
import { createRateLimiter } from "../utils/rate-limit.js";
import { environment } from "../config/environment.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import {
  addRoomImage,
  archiveRoom,
  createRoom,
  getRoom,
  removeRoomImage,
  setRoomStatus,
  updateAdminBooking,
  updateRoom,
} from "../services/hotel-service.js";
import {
  getAdminAvailabilityCalendar,
  getAdminRevenueReport,
  getExpandedDashboardStats,
} from "../services/admin-analytics-service.js";
import {
  cancelAdminBookingService,
  checkInAdminBooking,
  checkOutAdminBooking,
  getAdminBookingDetail,
  listAdminBookingsService,
  processBookingRefund,
} from "../services/admin-booking-service.js";
import {
  generateBookingInvoice,
  sendBookingReminderEmail,
} from "../services/booking-payment-service.js";
import {
  getAdminGuestDetail,
  listAdminGuests,
  updateAdminGuestStatus,
} from "../services/admin-guest-service.js";
import {
  auditContextFromRequest,
  recordAuditEvent,
} from "../services/audit-service.js";
import { getOperationalHealth } from "../observability/health.js";
import { errorAggregator } from "../observability/error-aggregator.js";
import { listFailedPayments } from "../services/admin-operations-service.js";
import { verifyEmailProvider } from "../services/email-service.js";
import {
  adminAvailabilityQuerySchema,
  adminBookingListQuerySchema,
  adminCancelBookingSchema,
  adminCheckInSchema,
  adminCheckOutSchema,
  adminDashboardQuerySchema,
  adminFailedPaymentsQuerySchema,
  adminGuestListQuerySchema,
  adminGuestStatusSchema,
  adminOperationsErrorsQuerySchema,
  adminOperationsHealthQuerySchema,
  adminRefundSchema,
  adminRevenueReportQuerySchema,
  auditLogListQuerySchema,
  bookingIdSchema,
  adminTestPaymentOrderSchema,
  paymentVerificationSchema,
  roomSchema,
  userIdSchema,
  userRoleSchema,
} from "../validators/schemas.js";
import { asyncHandler } from "../utils/async-handler.js";
import { AppError } from "../utils/app-error.js";
import {
  createAdminTestPaymentOrder,
  verifyAdminTestPayment,
} from '../services/booking-payment-service.js';
import adminContentRoutes from './admin-content-routes.js';

const router = Router();
const uploadLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const paymentLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: environment.s3.uploadMaxBytes,
    files: 1,
    fields: 0,
    parts: 1,
    fieldNameSize: 100,
    headerPairs: 100,
  },
  fileFilter(_request, file, callback) {
    if (
      !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(
        file.mimetype,
      )
    ) {
      callback(
        new AppError(
          400,
          "Upload a JPEG, PNG, WebP, or AVIF room image.",
          "INVALID_IMAGE_TYPE",
        ),
      );
      return;
    }
    callback(null, true);
  },
});

router.use(requireAuth, requireAdmin);
router.use("/content", adminContentRoutes);

router.post(
  '/test-payments/order',
  paymentLimiter,
  asyncHandler(async (request, response) => {
    const { amount } = adminTestPaymentOrderSchema.parse(request.body);
    const checkout = await createAdminTestPaymentOrder(amount, request.user, {
      paymentService: request.app.locals.paymentService,
      requestId: request.id,
    });
    response.status(201).json({ success: true, checkout });
  })
);

router.post(
  '/test-payments/verify',
  paymentLimiter,
  asyncHandler(async (request, response) => {
    const input = paymentVerificationSchema.parse(request.body);
    const payment = await verifyAdminTestPayment(input, {
      paymentService: request.app.locals.paymentService,
    });
    response.json({ success: true, payment });
  })
);

router.patch(
  "/users/:userId/role",
  asyncHandler(async (request, response) => {
    const targetUserId = userIdSchema.parse(request.params.userId);
    const { role } = userRoleSchema.parse(request.body);
    const profile = await request.app.locals.authService.setUserRole(
      request.app.locals.authRepository,
      request.user.userId,
      targetUserId,
      role,
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: "USER_ROLE_CHANGE",
      entityType: "USER",
      entityId: targetUserId,
      afterSummary: { role },
    });
    response.json({ success: true, profile });
  }),
);

router.get(
  "/dashboard",
  asyncHandler(async (request, response) => {
    const query = adminDashboardQuerySchema.parse(request.query);
    const stats = await getExpandedDashboardStats(
      request.app.locals.repository,
      query,
    );
    response.json({ success: true, stats });
  }),
);

router.get(
  "/availability",
  asyncHandler(async (request, response) => {
    const query = adminAvailabilityQuerySchema.parse(request.query);
    const availability = await getAdminAvailabilityCalendar(
      request.app.locals.repository,
      query,
    );
    response.json({ success: true, ...availability });
  }),
);

router.get(
  "/reports/revenue",
  asyncHandler(async (request, response) => {
    const query = adminRevenueReportQuerySchema.parse(request.query);
    const report = await getAdminRevenueReport(
      request.app.locals.repository,
      query,
    );
    response.json({ success: true, report });
  }),
);

router.get(
  "/rooms",
  asyncHandler(async (request, response) => {
    const rooms = await request.app.locals.repository.listRooms();
    response.json({
      success: true,
      rooms: await Promise.all(
        rooms.map((room) =>
          getRoom(request.app.locals.repository, room.roomId, { admin: true }),
        ),
      ),
    });
  }),
);

router.post(
  "/rooms",
  asyncHandler(async (request, response) => {
    const room = await createRoom(
      request.app.locals.repository,
      roomSchema.parse(request.body),
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: "ROOM_CREATE",
      entityType: "ROOM",
      entityId: room.roomId,
      afterSummary: { name: room.name, status: room.status, pricePerNight: room.pricePerNight },
    });
    response.status(201).json({ success: true, room });
  }),
);

router.get(
  "/rooms/:roomId",
  asyncHandler(async (request, response) => {
    const room = await getRoom(
      request.app.locals.repository,
      request.params.roomId,
      { admin: true },
    );
    response.json({ success: true, room });
  }),
);

router.put(
  "/rooms/:roomId",
  asyncHandler(async (request, response) => {
    const data = roomSchema.omit({ roomId: true }).parse(request.body);
    const room = await updateRoom(
      request.app.locals.repository,
      request.params.roomId,
      data,
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: "ROOM_UPDATE",
      entityType: "ROOM",
      entityId: room.roomId,
      afterSummary: { name: room.name, pricePerNight: room.pricePerNight },
    });
    response.json({ success: true, room });
  }),
);

router.delete(
  "/rooms/:roomId",
  asyncHandler(async (request, response) => {
    const room = await archiveRoom(
      request.app.locals.repository,
      request.params.roomId,
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: "ROOM_ARCHIVE",
      entityType: "ROOM",
      entityId: room.roomId,
      afterSummary: { status: room.status },
    });
    response.json({ success: true, room });
  }),
);

router.patch(
  "/rooms/:roomId/status",
  asyncHandler(async (request, response) => {
    const status = request.body?.status;
    if (!["ACTIVE", "ARCHIVED"].includes(status)) {
      throw new AppError(
        400,
        "Status must be ACTIVE or ARCHIVED.",
        "INVALID_ROOM_STATUS",
      );
    }
    const room = await setRoomStatus(
      request.app.locals.repository,
      request.params.roomId,
      status,
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: "ROOM_STATUS_CHANGE",
      entityType: "ROOM",
      entityId: room.roomId,
      afterSummary: { status: room.status },
    });
    response.json({ success: true, room });
  }),
);

router.post(
  "/rooms/:roomId/images",
  uploadLimiter,
  upload.single("image"),
  asyncHandler(async (request, response) => {
    const room = await addRoomImage(
      request.app.locals.repository,
      request.params.roomId,
      request.file,
      request.user.userId,
    );
    response.status(201).json({ success: true, room });
  }),
);

router.delete(
  "/rooms/:roomId/images",
  asyncHandler(async (request, response) => {
    const result = await removeRoomImage(
      request.app.locals.repository,
      request.params.roomId,
      request.body?.key,
    );
    response.json({ success: true, ...result });
  }),
);

router.get(
  "/bookings",
  asyncHandler(async (request, response) => {
    const query = adminBookingListQuerySchema.parse(request.query);
    const result = await listAdminBookingsService(
      request.app.locals.repository,
      query,
    );
    response.json({ success: true, ...result });
  }),
);

router.get(
  "/bookings/:bookingId",
  asyncHandler(async (request, response) => {
    const bookingId = bookingIdSchema.parse(request.params.bookingId);
    const booking = await getAdminBookingDetail(
      request.app.locals.repository,
      bookingId,
    );
    response.json({ success: true, booking });
  }),
);

router.post(
  "/bookings/:bookingId/check-in",
  asyncHandler(async (request, response) => {
    const bookingId = bookingIdSchema.parse(request.params.bookingId);
    const input = adminCheckInSchema.parse(request.body || {});
    const booking = await checkInAdminBooking(
      request.app.locals.repository,
      bookingId,
      input,
      auditContextFromRequest(request),
    );
    response.json({ success: true, booking });
  }),
);

router.post(
  "/bookings/:bookingId/check-out",
  asyncHandler(async (request, response) => {
    const bookingId = bookingIdSchema.parse(request.params.bookingId);
    const input = adminCheckOutSchema.parse(request.body || {});
    const booking = await checkOutAdminBooking(
      request.app.locals.repository,
      bookingId,
      input,
      auditContextFromRequest(request),
    );
    response.json({ success: true, booking });
  }),
);

router.post(
  "/bookings/:bookingId/cancel",
  asyncHandler(async (request, response) => {
    const bookingId = bookingIdSchema.parse(request.params.bookingId);
    const input = adminCancelBookingSchema.parse(request.body || {});
    const booking = await cancelAdminBookingService(
      request.app.locals.repository,
      bookingId,
      input,
      auditContextFromRequest(request),
    );
    response.json({ success: true, booking });
  }),
);

router.get(
  "/bookings/:bookingId/invoice",
  asyncHandler(async (request, response) => {
    const bookingId = bookingIdSchema.parse(request.params.bookingId);
    const invoice = await generateBookingInvoice(
      request.app.locals.repository,
      bookingId,
      request.user.userId,
      { isAdmin: true },
    );
    response.json({ success: true, invoice });
  }),
);

router.post(
  "/bookings/:bookingId/send-reminder",
  asyncHandler(async (request, response) => {
    const bookingId = bookingIdSchema.parse(request.params.bookingId);
    const booking = await sendBookingReminderEmail(
      request.app.locals.repository,
      bookingId,
      request.user.userId,
      { isAdmin: true },
    );
    response.json({ success: true, booking });
  }),
);

router.post(
  "/bookings/:bookingId/refund",
  asyncHandler(async (request, response) => {
    const bookingId = bookingIdSchema.parse(request.params.bookingId);
    const input = adminRefundSchema.parse(request.body);
    const booking = await processBookingRefund(
      request.app.locals.repository,
      bookingId,
      input,
      auditContextFromRequest(request),
      { refundProvider: request.app.locals.refundProvider },
    );
    response.json({ success: true, booking });
  }),
);

router.patch(
  "/bookings/:bookingId/status",
  asyncHandler(async (request, response) => {
    const status = request.body?.status;
    if (!["CANCELLED", "COMPLETED"].includes(status)) {
      throw new AppError(
        400,
        "Status must be CANCELLED or COMPLETED.",
        "INVALID_BOOKING_STATUS",
      );
    }
    const booking = await updateAdminBooking(
      request.app.locals.repository,
      request.params.bookingId,
      status,
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: status === "CANCELLED" ? "BOOKING_CANCEL" : "BOOKING_COMPLETE",
      entityType: "BOOKING",
      entityId: booking.bookingId,
      afterSummary: { status: booking.status },
    });
    response.json({ success: true, booking });
  }),
);

router.get(
  "/audit-logs",
  asyncHandler(async (request, response) => {
    const query = auditLogListQuerySchema.parse(request.query);
    const result = await request.app.locals.repository.listAuditLogs(query);
    response.json({ success: true, ...result });
  }),
);

router.get(
  "/guests",
  asyncHandler(async (request, response) => {
    const query = adminGuestListQuerySchema.parse(request.query);
    const result = await listAdminGuests(request.app.locals.repository, query);
    response.json({ success: true, ...result });
  }),
);

router.get(
  "/guests/:userId",
  asyncHandler(async (request, response) => {
    const userId = userIdSchema.parse(request.params.userId);
    const guest = await getAdminGuestDetail(
      request.app.locals.repository,
      userId,
    );
    response.json({ success: true, guest });
  }),
);

router.patch(
  "/guests/:userId/status",
  asyncHandler(async (request, response) => {
    const targetUserId = userIdSchema.parse(request.params.userId);
    const input = adminGuestStatusSchema.parse(request.body);
    const guest = await updateAdminGuestStatus(
      request.app.locals.repository,
      request.user.userId,
      targetUserId,
      input,
      auditContextFromRequest(request),
    );
    response.json({ success: true, guest });
  }),
);

router.get(
  "/operations/health",
  asyncHandler(async (request, response) => {
    const query = adminOperationsHealthQuerySchema.parse(request.query);
    const forceRefresh = query.refresh === "true";
    const health = await getOperationalHealth({
      repository: request.app.locals.repository,
      forceRefresh,
      verifyEmailFn: forceRefresh ? verifyEmailProvider : null,
    });
    response.json({ success: true, health });
  }),
);

router.get(
  "/operations/errors",
  asyncHandler(async (request, response) => {
    const query = adminOperationsErrorsQuerySchema.parse(request.query);
    const errors = errorAggregator.query(query);
    response.json({ success: true, errors });
  }),
);

router.get(
  "/operations/failed-payments",
  asyncHandler(async (request, response) => {
    const query = adminFailedPaymentsQuerySchema.parse(request.query);
    const failedPayments = await listFailedPayments(
      request.app.locals.repository,
      query,
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: "OPERATIONS_FAILED_PAYMENTS_VIEWED",
      entityType: "OPERATIONS",
      entityId: "failed-payments",
      afterSummary: {
        resultCount: failedPayments.items.length,
        totalMatches: failedPayments.total,
      },
    });
    response.json({ success: true, failedPayments });
  }),
);

export default router;
