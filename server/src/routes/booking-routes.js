import { Router } from "express";
import { createRateLimiter } from "../utils/rate-limit.js";
import { requireAuth } from "../middleware/auth.js";
import {
  createBooking,
  generateBookingInvoice,
  modifyBooking,
  quoteBooking,
  retryBookingPayment,
<<<<<<< HEAD
  sendBookingConfirmationEmail,
  sendBookingReminderEmail,
  simulateBookingPayment,
=======
  verifyBookingPayment,
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
} from '../services/booking-payment-service.js';
import {
  cancelBooking,
  getGuestBooking,
  listBookings,
} from "../services/hotel-service.js";
<<<<<<< HEAD
import {
  bookingModifySchema,
  bookingQuoteSchema,
  bookingSchema,
  simulatedPaymentSchema,
} from "../validators/schemas.js";
=======
import { bookingSchema, paymentVerificationSchema } from "../validators/schemas.js";
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
import { asyncHandler } from "../utils/async-handler.js";

const router = Router();
const bookingLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const paymentLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
});

router.use(requireAuth);

router.post(
  "/quote",
  bookingLimiter,
  asyncHandler(async (request, response) => {
    const input = bookingQuoteSchema.parse(request.body);
    const quote = await quoteBooking(request.app.locals.repository, input);
    response.json({ success: true, quote });
  }),
);

router.post(
  "/",
  bookingLimiter,
  asyncHandler(async (request, response) => {
    const input = bookingSchema.parse(request.body);
    const result = await createBooking(
      request.app.locals.repository,
      {
        ...input,
        userId: request.user.userId,
        profile: request.user,
      },
      { paymentService: request.app.locals.paymentService }
    );
    response.status(201).json({ success: true, ...result });
  }),
);

router.get(
  "/",
  asyncHandler(async (request, response) => {
    const bookings = await listBookings(request.app.locals.repository, {
      userId: request.user.userId,
    });
    response.json({ success: true, bookings });
  }),
);

router.get(
  "/:bookingId",
  asyncHandler(async (request, response) => {
    const booking = await getGuestBooking(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId,
    );
    response.json({ success: true, booking });
  }),
);

router.post(
  '/:bookingId/retry-payment',
  paymentLimiter,
  asyncHandler(async (request, response) => {
    const result = await retryBookingPayment(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/:bookingId/verify-payment',
  paymentLimiter,
  asyncHandler(async (request, response) => {
    const input = paymentVerificationSchema.parse(request.body);
    const booking = await verifyBookingPayment(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId,
      input,
      { paymentService: request.app.locals.paymentService }
    );
    response.json({ success: true, booking });
  })
);

router.patch(
  "/:bookingId",
  bookingLimiter,
  asyncHandler(async (request, response) => {
    const input = bookingModifySchema.parse(request.body);
    const booking = await modifyBooking(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId,
      input,
    );
    response.json({ success: true, booking });
  }),
);

router.post(
  "/:bookingId/modify",
  bookingLimiter,
  asyncHandler(async (request, response) => {
    const input = bookingModifySchema.parse(request.body);
    const booking = await modifyBooking(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId,
      input,
    );
    response.json({ success: true, booking });
  }),
);

router.get(
  "/:bookingId/invoice",
  asyncHandler(async (request, response) => {
    const invoice = await generateBookingInvoice(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId,
    );
    response.json({ success: true, invoice });
  }),
);

router.post(
  "/:bookingId/resend-confirmation",
  paymentLimiter,
  asyncHandler(async (request, response) => {
    const booking = await sendBookingConfirmationEmail(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId,
    );
    response.json({ success: true, booking });
  }),
);

router.post(
  "/:bookingId/send-reminder",
  paymentLimiter,
  asyncHandler(async (request, response) => {
    const booking = await sendBookingReminderEmail(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId,
    );
    response.json({ success: true, booking });
  }),
);

router.post(
  '/:bookingId/cancel',
  asyncHandler(async (request, response) => {
    const booking = await cancelBooking(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.userId,
    );
    response.json({ success: true, booking });
  }),
);

export default router;
