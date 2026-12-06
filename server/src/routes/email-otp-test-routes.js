import { Router } from "express";
import { createRateLimiter } from "../utils/rate-limit.js";
import { environment } from "../config/environment.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { AppError } from "../utils/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  testEmailOtpSendSchema,
  testEmailOtpVerifySchema,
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
    !environment.email.testPageEnabled ||
    !loopback
  ) {
    return next(
      new AppError(
        404,
        "The test email OTP page is not available.",
        "ROUTE_NOT_FOUND",
      ),
    );
  }
  if (environment.dataStore !== "dynamodb") {
    return next(
      new AppError(
        503,
        "Configure DATA_STORE=dynamodb to persist test email OTP challenges.",
        "TEST_EMAIL_OTP_DATABASE_REQUIRED",
      ),
    );
  }
  return next();
}

function requireProductionTestPage(_request, _response, next) {
  if (
    environment.nodeEnv !== "production" ||
    !environment.email.testPageEnabled
  ) {
    return next(
      new AppError(
        404,
        "The test email OTP page is not available.",
        "ROUTE_NOT_FOUND",
      ),
    );
  }
  if (environment.dataStore !== "dynamodb") {
    return next(
      new AppError(
        503,
        "Configure DATA_STORE=dynamodb to persist test email OTP challenges.",
        "TEST_EMAIL_OTP_DATABASE_REQUIRED",
      ),
    );
  }
  return next();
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
    const { email } = testEmailOtpSendSchema.parse(request.body);
    const result = await request.app.locals.testEmailOtpService.sendOtp(
      request.app.locals.authRepository,
      email,
    );
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/verify",
  verifyLimiter,
  asyncHandler(async (request, response) => {
    const { email, code } = testEmailOtpVerifySchema.parse(request.body);
    const result = await request.app.locals.testEmailOtpService.verifyOtp(
      request.app.locals.authRepository,
      email,
      code,
    );
    response.json({ success: true, ...result });
  }),
);

export default router;
