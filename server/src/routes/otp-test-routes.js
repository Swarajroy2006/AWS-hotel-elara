import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { environment } from '../config/environment.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { normalizePhone } from '../services/auth-service.js';
import { AppError } from '../utils/app-error.js';
import { asyncHandler } from '../utils/async-handler.js';
import { testOtpSendSchema, testOtpVerifySchema } from '../validators/schemas.js';

const router = Router();
const sendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

function requireDevelopmentTestPage(request, _response, next) {
  const remoteAddress = request.socket.remoteAddress;
  const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress);
  if (
    environment.nodeEnv !== 'development' ||
    !environment.sms.testPageEnabled ||
    !loopback
  ) {
    return next(new AppError(404, 'The test OTP page is not available.', 'ROUTE_NOT_FOUND'));
  }
  if (environment.dataStore !== 'dynamodb') {
    return next(new AppError(
      503,
      'Configure DATA_STORE=dynamodb to persist test OTP challenges.',
      'TEST_OTP_DATABASE_REQUIRED'
    ));
  }
  return next();
}

function requireProductionTestPage(_request, _response, next) {
  if (environment.nodeEnv !== 'production' || !environment.sms.testPageEnabled) {
    return next(new AppError(404, 'The test OTP page is not available.', 'ROUTE_NOT_FOUND'));
  }
  if (environment.dataStore !== 'dynamodb') {
    return next(new AppError(
      503,
      'Configure DATA_STORE=dynamodb to persist test OTP challenges.',
      'TEST_OTP_DATABASE_REQUIRED'
    ));
  }
  return next();
}

function requireVerifiedAdminPhone(request, phoneNumber) {
  if (environment.nodeEnv !== 'production') return;
  if (!request.user.phoneVerified || !request.user.phoneNumber) {
    throw new AppError(
      403,
      'Verify a mobile number on your administrator account before testing SMS delivery.',
      'TEST_OTP_ADMIN_PHONE_REQUIRED'
    );
  }
  if (normalizePhone(phoneNumber) !== normalizePhone(request.user.phoneNumber)) {
    throw new AppError(
      403,
      'Production SMS tests can only be sent to your verified administrator mobile number.',
      'TEST_OTP_ADMIN_PHONE_ONLY'
    );
  }
}

function testOtpService(request) {
  return request.app.locals.testOtpService;
}

if (environment.nodeEnv === 'production') {
  router.use(requireProductionTestPage, requireAuth, requireAdmin);
} else {
  router.use(requireDevelopmentTestPage);
}

router.post(
  '/send',
  sendLimiter,
  asyncHandler(async (request, response) => {
    const { phoneNumber } = testOtpSendSchema.parse(request.body);
    requireVerifiedAdminPhone(request, phoneNumber);
    const result = await testOtpService(request).sendOtp(
      request.app.locals.authRepository,
      phoneNumber
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/verify',
  verifyLimiter,
  asyncHandler(async (request, response) => {
    const { phoneNumber, code } = testOtpVerifySchema.parse(request.body);
    requireVerifiedAdminPhone(request, phoneNumber);
    const result = await testOtpService(request).verifyOtp(
      request.app.locals.authRepository,
      phoneNumber,
      code
    );
    response.json({ success: true, ...result });
  })
);

export default router;
