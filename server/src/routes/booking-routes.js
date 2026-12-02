import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import {
  cancelBooking,
  createBooking,
  getGuestBooking,
  listBookings,
} from '../services/hotel-service.js';
import { getAccessToken, getProfile } from '../services/auth-service.js';
import { bookingSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/async-handler.js';

const router = Router();
const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

router.use(requireAuth);

router.post(
  '/',
  bookingLimiter,
  asyncHandler(async (request, response) => {
    const input = bookingSchema.parse(request.body);
    const profile = await getProfile(getAccessToken(request));
    const booking = await createBooking(request.app.locals.repository, {
      ...input,
      userSub: request.user.sub,
      profile,
    });
    response.status(201).json({ success: true, booking });
  })
);

router.get(
  '/',
  asyncHandler(async (request, response) => {
    const bookings = await listBookings(request.app.locals.repository, {
      userSub: request.user.sub,
    });
    response.json({ success: true, bookings });
  })
);

router.get(
  '/:bookingId',
  asyncHandler(async (request, response) => {
    const booking = await getGuestBooking(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.sub
    );
    response.json({ success: true, booking });
  })
);

router.post(
  '/:bookingId/cancel',
  asyncHandler(async (request, response) => {
    const booking = await cancelBooking(
      request.app.locals.repository,
      request.params.bookingId,
      request.user.sub
    );
    response.json({ success: true, booking });
  })
);

export default router;
