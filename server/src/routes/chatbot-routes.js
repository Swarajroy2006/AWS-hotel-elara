import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middleware/auth.js';
import { fulfillChatIntent } from '../chatbot/handlers/chatbot-handler.js';
import { createRateLimiter } from '../utils/rate-limit.js';
import { asyncHandler } from '../utils/async-handler.js';
import { environment } from '../config/environment.js';

const router = Router();
const chatbotLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

const messageSchema = z.object({
  sessionId: z.string().trim().regex(/^[A-Za-z0-9-]{8,100}$/),
  message: z.string().trim().min(1).max(1024),
}).strict();

router.post(
  '/messages',
  chatbotLimiter,
  optionalAuth,
  asyncHandler(async (request, response) => {
    const input = messageSchema.parse(request.body);
    const lexResponse = await request.app.locals.chatbotService({
      sessionId: input.sessionId,
      text: input.message,
    });
    const result = await fulfillChatIntent({
      repository: request.app.locals.repository,
      user: request.user || null,
      lexResponse,
      paymentMode: environment.payment.mode,
    });
    response.json({ success: true, ...result });
  })
);

export default router;
