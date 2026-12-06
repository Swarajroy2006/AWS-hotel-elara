import { Router } from 'express';
import { getAvailability, getRoom, listRooms } from '../services/hotel-service.js';
import { quoteBooking } from '../services/booking-payment-service.js';
import { availabilityQuerySchema, bookingQuoteSchema, roomListQuerySchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/async-handler.js';

const router = Router();

router.post(
  '/quote',
  asyncHandler(async (request, response) => {
    const input = bookingQuoteSchema.parse(request.body);
    const quote = await quoteBooking(request.app.locals.repository, input);
    response.json({ success: true, quote });
  })
);

router.get(
  '/',
  asyncHandler(async (request, response) => {
    const filters = roomListQuerySchema.parse(request.query);
    const rooms = await listRooms(request.app.locals.repository, filters);
    response.json({ success: true, rooms });
  })
);

router.get(
  '/:roomId/availability',
  asyncHandler(async (request, response) => {
    const query = availabilityQuerySchema.parse(request.query);
    const availability = await getAvailability(request.app.locals.repository, {
      roomId: request.params.roomId,
      ...query,
    });
    response.json({ success: true, ...availability });
  })
);

router.get(
  '/:roomId',
  asyncHandler(async (request, response) => {
    const room = await getRoom(request.app.locals.repository, request.params.roomId);
    response.json({ success: true, room });
  })
);

export default router;
