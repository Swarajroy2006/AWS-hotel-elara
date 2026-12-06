import { Router } from 'express';
import { contactInquirySchema } from '../validators/schemas.js';
import { sendContactInquiry as defaultSendContactInquiry } from '../services/email-service.js';
import { asyncHandler } from '../utils/async-handler.js';
import { createRateLimiter } from '../utils/rate-limit.js';
import { AppError } from '../utils/app-error.js';
import { errorFields, logger } from '../utils/logger.js';

const router = Router();
const contactLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 5 });
const genericSuccessMessage = 'Thank you for reaching out. Our concierge team will be in touch soon.';
const genericFailureMessage = 'We could not send your message right now. Please try again later or contact the concierge directly.';

router.post('/', contactLimiter, asyncHandler(async (request, response) => {
  const input = contactInquirySchema.parse(request.body);
  const sendContactInquiry = request.app.locals.sendContactInquiry || defaultSendContactInquiry;

  // Honeypot submissions receive the same response without sending an email.
  if (input.website) {
    response.status(202).json({ success: true, delivered: false, message: genericSuccessMessage });
    return;
  }

  try {
    await sendContactInquiry(input);
  } catch (error) {
    logger.error('contact.delivery_failed', { requestId: request.id, ...errorFields(error) });
    throw new AppError(503, genericFailureMessage, 'CONTACT_DELIVERY_FAILED');
  }

  response.status(202).json({ success: true, delivered: true, message: genericSuccessMessage });
}));

export default router;
