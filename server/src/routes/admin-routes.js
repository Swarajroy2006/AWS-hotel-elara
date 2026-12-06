import { Router } from "express";
import multer from "multer";
import { createRateLimiter } from "../utils/rate-limit.js";
import { environment } from "../config/environment.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import {
  addRoomImage,
  archiveRoom,
  createRoom,
  getDashboardStats,
  getRoom,
  listBookings,
  removeRoomImage,
  setRoomStatus,
  updateAdminBooking,
  updateRoom,
} from "../services/hotel-service.js";
import {
  adminTestPaymentOrderSchema,
  adminBookingListQuerySchema,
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
    const profile = await request.app.locals.authService.setUserRole(
      request.app.locals.authRepository,
      request.user.userId,
      userIdSchema.parse(request.params.userId),
      userRoleSchema.parse(request.body).role,
    );
    response.json({ success: true, profile });
  }),
);

router.get(
  "/dashboard",
  asyncHandler(async (request, response) => {
    const stats = await getDashboardStats(request.app.locals.repository);
    response.json({ success: true, stats });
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
    const bookings = await listBookings(request.app.locals.repository, {
      limit: 10000,
    });
    const { status, from, to, search } = adminBookingListQuerySchema.parse(
      request.query,
    );
    const filtered = bookings.filter((booking) => {
      if (status && booking.status !== status) return false;
      if (from && booking.checkIn < from) return false;
      if (to && booking.checkIn > to) return false;
      if (search) {
        const needle = String(search).toLowerCase();
        const haystack = [
          booking.bookingId,
          booking.guest?.email,
          booking.guest?.firstName,
          booking.guest?.lastName,
          booking.roomName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
    response.json({ success: true, bookings: filtered });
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
    response.json({ success: true, booking });
  }),
);

export default router;
