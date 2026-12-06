import { Router } from 'express';
import { processRazorpayWebhook } from '../services/booking-payment-service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';

const router = Router();

router.post(
  '/',
  asyncHandler(async (request, response) => {
    if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
      throw new AppError(400, 'A raw JSON Razorpay webhook body is required.', 'INVALID_PAYMENT_WEBHOOK');
    }

    const eventId = request.get('x-razorpay-event-id');
    if (!eventId || !/^[A-Za-z0-9._:-]{1,128}$/.test(eventId)) {
      throw new AppError(400, 'The Razorpay event ID is missing or invalid.', 'INVALID_PAYMENT_WEBHOOK');
    }
    if (!request.app.locals.paymentService.verifyWebhookSignature(
      request.body,
      request.get('x-razorpay-signature')
    )) {
      throw new AppError(400, 'Razorpay webhook signature is invalid.', 'INVALID_WEBHOOK_SIGNATURE');
    }

    let event;
    try {
      event = JSON.parse(request.body.toString('utf8'));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new AppError(400, 'Razorpay webhook body is not valid JSON.', 'INVALID_PAYMENT_WEBHOOK');
    }

    const result = await processRazorpayWebhook(
      request.app.locals.repository,
      eventId,
      event,
      { paymentService: request.app.locals.paymentService }
    );
    response.json({ success: true, ...result });
  })
);

export default router;
