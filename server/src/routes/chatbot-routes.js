import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../utils/rate-limit.js';
import { asyncHandler } from '../utils/async-handler.js';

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

function lexMessage(lexResponse) {
  return (lexResponse.messages || [])
    .map((item) => item.content)
    .filter(Boolean)
    .join('\n');
}

function fulfillmentPayload(lexResponse, turnId) {
  // Lambda may return a correlated validation or fallback response from the
  // DialogCodeHook while Lex keeps the intent InProgress. Only the per-turn
  // identifier determines whether this session attribute belongs to this request.
  const raw = lexResponse.sessionState?.sessionAttributes?.elarynResponse;
  if (typeof raw !== 'string') return null;

  try {
    const payload = JSON.parse(raw);
    return payload?.turnId === turnId ? payload : null;
  } catch {
    return null;
  }
}

router.post(
  '/messages',
  chatbotLimiter,
  optionalAuth,
  asyncHandler(async (request, response) => {
    const input = messageSchema.parse(request.body);
    const turnId = randomUUID();
    const isAuthenticated = Boolean(request.user);
    const lexResponse = await request.app.locals.chatbotService({
      sessionId: input.sessionId,
      text: input.message,
      isAuthenticated,
      turnId,
    });
    const payload = fulfillmentPayload(lexResponse, turnId);
    const result = {
      message: payload?.message || lexMessage(lexResponse) || 'I could not complete that request.',
      intent: payload?.intent || lexResponse.sessionState?.intent?.name || 'FallbackIntent',
      authenticated: isAuthenticated,
    };

    const slotToElicit = lexResponse.sessionState?.dialogAction?.slotToElicit;
    const dateSlot = payload?.dateSlot
      || (slotToElicit === 'CheckInDate' || slotToElicit === 'CheckOutDate' ? slotToElicit : undefined);
    if (dateSlot === 'CheckInDate' || dateSlot === 'CheckOutDate') result.dateSlot = dateSlot;

    for (const key of ['rooms', 'facilities', 'suggestions', 'requiresLogin', 'bookingAction']) {
      if (payload && payload[key] !== undefined) result[key] = payload[key];
    }

    response.json({ success: true, ...result });
  })
);

export default router;
