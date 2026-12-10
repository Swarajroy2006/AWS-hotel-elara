import { Router } from "express";
import { createRateLimiter } from "../utils/rate-limit.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { environment } from "../config/environment.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  changePasswordSchema,
  emailPasswordSchema,
  emailChangeSchema,
  emailSchema,
  loginOtpSendSchema,
  loginOtpVerifySchema,
  passwordResetStartSchema,
  phoneChangeSchema,
  profileSchema,
  registerSchema,
  registrationOtpSchema,
  resetPasswordSchema,
  verifyCodeSchema,
  verifyCodeOnlySchema,
  bootstrapAdminSchema,
} from "../validators/schemas.js";
import { safeUser } from "../services/auth-service.js";
import multer from "multer";
import {
  deleteProfilePhoto,
  privateProfilePhotoUrl,
  uploadProfilePhoto,
} from "../services/cloudinary-service.js";
import { AppError } from "../utils/app-error.js";
import { errorFields, logger } from "../utils/logger.js";

const router = Router();
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const otpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const loginOtpSendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const profilePhotoLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const profilePhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5242880, files: 1 },
});

export function validateProfilePhoto(file) {
  if (!file?.buffer?.length)
    throw new AppError(
      400,
      "Choose a profile photo to upload.",
      "PHOTO_REQUIRED",
    );
  if (file.buffer.length > 5 * 1024 * 1024)
    throw new AppError(
      413,
      "Profile photos must be 5 MB or smaller.",
      "PHOTO_TOO_LARGE",
    );
  const allowed = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
  ]);
  if (!allowed.has(file.mimetype))
    throw new AppError(
      400,
      "Use a JPEG, PNG, WebP, or AVIF image.",
      "PHOTO_TYPE_INVALID",
    );
  const bytes = file.buffer;
  const valid =
    file.mimetype === "image/jpeg"
      ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : file.mimetype === "image/png"
        ? bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : file.mimetype === "image/webp"
          ? bytes.subarray(0, 4).toString() === "RIFF" &&
            bytes.subarray(8, 12).toString() === "WEBP"
          : bytes.subarray(4, 12).toString() === "ftypavif" ||
            bytes.subarray(4, 12).toString() === "ftypavis";
  if (!valid)
    throw new AppError(
      400,
      "The image contents do not match its file type.",
      "PHOTO_SIGNATURE_INVALID",
    );
}

async function currentProfile(request) {
  const user = await authRepository(request).getUserById(request.user.userId);
  return safeUser(user, {
    profilePhotoUrl: privateProfilePhotoUrl(user?.profilePhoto),
  });
}

const sessionCookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: environment.nodeEnv === "production",
  sameSite: "strict",
  path: "/api",
  ...(maxAge ? { maxAge } : {}),
});

const csrfCookieOptions = (maxAge) => ({
  httpOnly: false,
  secure: environment.nodeEnv === "production",
  sameSite: "strict",
  path: "/",
  ...(maxAge ? { maxAge } : {}),
});

function setSessionCookies(response, session) {
  response.cookie(
    "elara_session",
    session.token,
    sessionCookieOptions(environment.auth.sessionTtlSeconds * 1000),
  );
  response.cookie(
    "elara_csrf",
    session.csrfToken,
    csrfCookieOptions(environment.auth.sessionTtlSeconds * 1000),
  );
}

function clearSessionCookies(response) {
  response.clearCookie("elara_session", sessionCookieOptions());
  response.clearCookie("elara_csrf", csrfCookieOptions());
}

function authService(request) {
  return request.app.locals.authService;
}

function authRepository(request) {
  return request.app.locals.authRepository;
}

function userAgent(request) {
  return request.get("user-agent") || "";
}

async function verifyEmail(request, response) {
  const result = await authService(request).verifyEmail(
    authRepository(request),
    verifyCodeSchema.parse(request.body),
  );
  response.json({
    success: true,
    message: "Your email address is verified.",
    profile: result,
  });
}

async function verifyPhone(request, response) {
  const result = await authService(request).verifyPhone(
    authRepository(request),
    verifyCodeSchema.parse(request.body),
  );
  response.json({
    success: true,
    message: "Your mobile number is verified.",
    profile: result,
  });
}

router.post(
  "/register",
  authLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).register(
      authRepository(request),
      registerSchema.parse(request.body),
    );
    response.status(201).json({ success: true, ...result });
  }),
);

router.post("/verify-email", otpLimiter, asyncHandler(verifyEmail));
router.post("/confirm", otpLimiter, asyncHandler(verifyEmail));
router.post("/verify-phone", otpLimiter, asyncHandler(verifyPhone));
router.post("/verify-mobile", otpLimiter, asyncHandler(verifyPhone));

router.post(
  "/verify-registration",
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).verifyRegistration(
      authRepository(request),
      registrationOtpSchema.parse(request.body),
    );
    response.json({
      success: true,
      message: "Your registration contact is verified.",
      profile: result,
    });
  }),
);

router.post(
  "/resend-registration-otp",
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).resendVerification(
      authRepository(request),
      loginOtpSendSchema.parse(request.body),
    );
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/resend-email-otp",
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).resendVerification(
      authRepository(request),
      { ...emailSchema.parse(request.body), channel: "email" },
    );
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/resend-mobile-otp",
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).resendVerification(
      authRepository(request),
      { ...emailSchema.parse(request.body), channel: "sms" },
    );
    response.json({ success: true, ...result });
  }),
);

async function signIn(request, response, admin) {
  const session = await authService(request).login(
    authRepository(request),
    emailPasswordSchema.parse(request.body),
    {
      admin,
      userAgent: userAgent(request),
      priorToken: request.cookies?.elara_session || "",
    },
  );
  setSessionCookies(response, session);
  response.json({
    success: true,
    message: admin ? "Administrator signed in." : "Signed in.",
    profile: session.user,
    isAdmin: session.role === "ADMIN",
  });
}

router.post(
  "/login",
  authLimiter,
  asyncHandler((request, response) => signIn(request, response, false)),
);
router.post(
  "/admin-login",
  authLimiter,
  asyncHandler((request, response) => signIn(request, response, true)),
);

router.post(
  "/login/send-otp",
  loginOtpSendLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).sendLoginOtp(
      authRepository(request),
      loginOtpSendSchema.parse(request.body),
    );
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/login/verify-otp",
  otpLimiter,
  asyncHandler(async (request, response) => {
    const session = await authService(request).verifyLoginOtp(
      authRepository(request),
      loginOtpVerifySchema.parse(request.body),
      {
        userAgent: userAgent(request),
        priorToken: request.cookies?.elara_session || "",
      },
    );
    setSessionCookies(response, session);
    response.json({
      success: true,
      message: "Signed in.",
      profile: session.user,
      isAdmin: session.role === "ADMIN",
    });
  }),
);

router.post(
  "/refresh",
  requireAuth,
  asyncHandler(async (request, response) => {
    const session = await authService(request).rotateSession(
      authRepository(request),
      request.user,
      request.sessionTokenHash,
      userAgent(request),
    );
    setSessionCookies(response, session);
    response.json({ success: true, message: "Session rotated." });
  }),
);

router.post(
  "/logout",
  asyncHandler(async (request, response) => {
    await authService(request).revokeSession(
      authRepository(request),
      request.cookies?.elara_session,
    );
    clearSessionCookies(response);
    response.status(204).end();
  }),
);

router.post(
  "/forgot-password",
  authLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).startPasswordReset(
      authRepository(request),
      passwordResetStartSchema.parse(request.body),
    );
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/reset-password",
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).finishPasswordReset(
      authRepository(request),
      resetPasswordSchema.parse(request.body),
    );
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/change-password",
  requireAuth,
  asyncHandler(async (request, response) => {
    const result = await authService(request).changePassword(
      authRepository(request),
      request.user,
      changePasswordSchema.parse(request.body),
    );
    clearSessionCookies(response);
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/bootstrap-admin",
  authLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).bootstrapAdmin(
      authRepository(request),
      bootstrapAdminSchema.parse(request.body),
    );
    response.json({
      success: true,
      message: "The first administrator has been provisioned.",
      profile: result,
    });
  }),
);

router.get(
  "/me",
  optionalAuth,
  asyncHandler(async (request, response) => {
    if (!request.user) {
      response.json({
        success: true,
        authenticated: false,
        profile: null,
        isAdmin: false,
      });
      return;
    }
    response.json({
      success: true,
      authenticated: true,
      profile: await currentProfile(request),
      isAdmin: request.user.role === "ADMIN",
    });
  }),
);

router.post(
  "/me/profile-photo",
  requireAuth,
  profilePhotoLimiter,
  profilePhotoUpload.single("photo"),
  asyncHandler(async (request, response) => {
    validateProfilePhoto(request.file);
    const repository = authRepository(request);
    const existingUser = await repository.getUserById(request.user.userId);
    const uploaded = await uploadProfilePhoto(request.file.buffer, {
      userId: request.user.userId,
      formatHint:
        request.file.mimetype === "image/jpeg"
          ? "jpg"
          : request.file.mimetype.split("/")[1],
    });
    let updated;
    try {
      updated = await repository.updateUser(request.user.userId, {
        profilePhoto: uploaded,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      try {
        await deleteProfilePhoto(uploaded);
      } catch (cleanupError) {
        logger.warn("auth.profile_photo_cleanup_failed", {
          ...errorFields(cleanupError),
          userId: request.user.userId,
        });
      }
      throw error;
    }
    try {
      if (existingUser.profilePhoto)
        await deleteProfilePhoto(existingUser.profilePhoto);
    } catch (cleanupError) {
      logger.warn("auth.previous_profile_photo_cleanup_failed", {
        ...errorFields(cleanupError),
        userId: request.user.userId,
      });
    }
    response.json({
      success: true,
      profile: safeUser(updated, {
        profilePhotoUrl: privateProfilePhotoUrl(uploaded),
      }),
    });
  }),
);

router.delete(
  "/me/profile-photo",
  requireAuth,
  profilePhotoLimiter,
  asyncHandler(async (request, response) => {
    const repository = authRepository(request);
    const existingUser = await repository.getUserById(request.user.userId);
    const updated = await repository.updateUser(request.user.userId, {
      profilePhoto: null,
      updatedAt: new Date().toISOString(),
    });
    try {
      if (existingUser.profilePhoto)
        await deleteProfilePhoto(existingUser.profilePhoto);
    } catch (error) {
      logger.warn("auth.profile_photo_cleanup_failed_after_metadata_removal", {
        ...errorFields(error),
        userId: request.user.userId,
      });
    }
    response.json({
      success: true,
      profile: safeUser(updated, { profilePhotoUrl: null }),
    });
  }),
);

router.patch(
  "/me",
  requireAuth,
  asyncHandler(async (request, response) => {
    const profile = await authService(request).updateProfile(
      authRepository(request),
      request.user.userId,
      profileSchema.parse(request.body),
    );
    response.json({ success: true, profile });
  }),
);

router.post(
  "/me/change-phone",
  requireAuth,
  asyncHandler(async (request, response) => {
    const { phoneNumber, currentPassword } = phoneChangeSchema.parse(
      request.body,
    );
    const result = await authService(request).requestPhoneChange(
      authRepository(request),
      request.user,
      phoneNumber,
      currentPassword,
    );
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/me/verify-phone-change",
  requireAuth,
  asyncHandler(async (request, response) => {
    const { code } = verifyCodeOnlySchema.parse(request.body);
    const profile = await authService(request).verifyPhoneChange(
      authRepository(request),
      request.user,
      code,
    );
    response.json({
      success: true,
      message: "Mobile number updated.",
      profile,
    });
  }),
);

router.post(
  "/me/change-email",
  requireAuth,
  asyncHandler(async (request, response) => {
    const { email, currentPassword } = emailChangeSchema.parse(request.body);
    const result = await authService(request).requestEmailChange(
      authRepository(request),
      request.user,
      email,
      currentPassword,
    );
    response.json({ success: true, ...result });
  }),
);

router.post(
  "/me/verify-email-change",
  requireAuth,
  asyncHandler(async (request, response) => {
    const { code } = verifyCodeOnlySchema.parse(request.body);
    const profile = await authService(request).verifyEmailChange(
      authRepository(request),
      request.user,
      code,
    );
    response.json({
      success: true,
      message: "Email address updated.",
      profile,
    });
  }),
);

export default router;
