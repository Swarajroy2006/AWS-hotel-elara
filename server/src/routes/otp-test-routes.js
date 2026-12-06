import { Router } from "express";
import { createRateLimiter } from "../utils/rate-limit.js";
import { environment } from "../config/environment.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { AppError } from "../utils/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  testOtpSendSchema,
  testOtpVerifySchema,
} from "../validators/schemas.js";

const router = Router();
const sendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const verifyLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

function requireDevelopmentTestPage(request, _response, next) {
  const remoteAddress = request.socket.remoteAddress;
  const loopback = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
    remoteAddress,
  );
  if (
    environment.nodeEnv !== "development" ||
    !environment.sms.testPageEnabled ||
    !loopback
  ) {
    return next(
      new AppError(
        404,
        "The test OTP page is not available.",
        "ROUTE_NOT_FOUND",
      ),
    );
  }
  if (environment.dataStore !== "dynamodb") {
    return next(
      new AppError(
        503,
        "Configure DATA_STORE=dynamodb to persist test OTP challenges.",
        "TEST_OTP_DATABASE_REQUIRED",
      ),
    );
  }
  return next();
}

function requireProductionTestPage(_request, _response, next) {
  if (
    environment.nodeEnv !== "production" ||
    !environment.sms.testPageEnabled
  ) {
    return next(
      new AppError(
        404,
        "The test OTP page is not available.",
        "ROUTE_NOT_FOUND",
      ),
    );
  }
  if (environment.dataStore !== "dynamodb") {
    return next(
      new AppError(
        503,
        "Configure DATA_STORE=dynamodb to persist test OTP challenges.",
        "TEST_OTP_DATABASE_REQUIRED",
      ),
    );
  }
  return next();
}

function testOtpService(request) {
  return request.app.locals.testOtpService;
}

if (environment.nodeEnv === "production") {
  router.use(requireProductionTestPage, requireAuth, requireAdmin);
} else {
  router.use(requireDevelopmentTestPage);
}

router.post(
  "/send",
  sendLimiter,
  asyncHandler(async (request, response) => {
    const { phoneNumber } = testOtpSendSchema.parse(request.body);
    const result = await testOtpService(request).sendOtp(
      request.app.locals.authRepository,
      phoneNumber,
    );
    response.json({
      success: result.deliveryStatus !== "unconfirmed",
      ...result,
    });
  }),
);

router.post(
  "/verify",
  verifyLimiter,
  asyncHandler(async (request, response) => {
    const { phoneNumber, code } = testOtpVerifySchema.parse(request.body);
    const result = await testOtpService(request).verifyOtp(
      request.app.locals.authRepository,
      phoneNumber,
      code,
    );
    response.json({ success: true, ...result });
  }),
);

export default router;
