import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { environment } from '../config/environment.js';
import { asyncHandler } from '../utils/async-handler.js';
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
} from '../validators/schemas.js';
import { safeUser } from '../services/auth-service.js';
import { deleteProfilePhoto, getProfilePhotoUrl, uploadProfilePhoto } from '../services/s3-service.js';
import { AppError } from '../utils/app-error.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

const profilePhotoLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const profilePhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.min(environment.s3.uploadMaxBytes, 5 * 1024 * 1024),
    files: 1,
    fields: 0,
    parts: 1,
    fieldNameSize: 100,
    headerPairs: 100,
  },
  fileFilter(_request, file, callback) {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) {
      callback(new AppError(400, 'Upload a JPEG, PNG, WebP, or AVIF profile photo.', 'INVALID_IMAGE_TYPE'));
      return;
    }
    callback(null, true);
  },
});

const sessionCookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: environment.nodeEnv === 'production',
  sameSite: 'strict',
  path: '/api',
  ...(maxAge ? { maxAge } : {}),
});

const csrfCookieOptions = (maxAge) => ({
  httpOnly: false,
  secure: environment.nodeEnv === 'production',
  sameSite: 'strict',
  path: '/',
  ...(maxAge ? { maxAge } : {}),
});

function setSessionCookies(response, session) {
  response.cookie(
    'elara_session',
    session.token,
    sessionCookieOptions(environment.auth.sessionTtlSeconds * 1000)
  );
  response.cookie(
    'elara_csrf',
    session.csrfToken,
    csrfCookieOptions(environment.auth.sessionTtlSeconds * 1000)
  );
}

function clearSessionCookies(response) {
  response.clearCookie('elara_session', sessionCookieOptions());
  response.clearCookie('elara_csrf', csrfCookieOptions());
}

function authService(request) {
  return request.app.locals.authService;
}

function authRepository(request) {
  return request.app.locals.authRepository;
}

function userAgent(request) {
  return request.get('user-agent') || '';
}

async function verifyEmail(request, response) {
  const result = await authService(request).verifyEmail(
    authRepository(request),
    verifyCodeSchema.parse(request.body)
  );
  response.json({ success: true, message: 'Your email address is verified.', profile: result });
}

async function verifyPhone(request, response) {
  const result = await authService(request).verifyPhone(
    authRepository(request),
    verifyCodeSchema.parse(request.body)
  );
  response.json({ success: true, message: 'Your mobile number is verified.', profile: result });
}

router.post(
  '/register',
  authLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).register(
      authRepository(request),
      registerSchema.parse(request.body)
    );
    response.status(201).json({ success: true, ...result });
  })
);

router.post('/verify-email', otpLimiter, asyncHandler(verifyEmail));
router.post('/confirm', otpLimiter, asyncHandler(verifyEmail));
router.post('/verify-phone', otpLimiter, asyncHandler(verifyPhone));
router.post('/verify-mobile', otpLimiter, asyncHandler(verifyPhone));

router.post(
  '/verify-registration',
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).verifyRegistration(
      authRepository(request),
      registrationOtpSchema.parse(request.body)
    );
    response.json({ success: true, message: 'Your registration contact is verified.', profile: result });
  })
);

router.post(
  '/resend-registration-otp',
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).resendVerification(
      authRepository(request),
      loginOtpSendSchema.parse(request.body)
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/resend-email-otp',
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).resendVerification(
      authRepository(request),
      { ...emailSchema.parse(request.body), channel: 'email' }
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/resend-mobile-otp',
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).resendVerification(
      authRepository(request),
      { ...emailSchema.parse(request.body), channel: 'sms' }
    );
    response.json({ success: true, ...result });
  })
);

async function signIn(request, response, admin) {
  const session = await authService(request).login(
    authRepository(request),
    emailPasswordSchema.parse(request.body),
    {
      admin,
      userAgent: userAgent(request),
      priorToken: request.cookies?.elara_session || '',
    }
  );
  setSessionCookies(response, session);
  response.json({
    success: true,
    message: admin ? 'Administrator signed in.' : 'Signed in.',
    profile: session.user,
    isAdmin: session.role === 'ADMIN',
  });
}

router.post('/login', authLimiter, asyncHandler((request, response) => signIn(request, response, false)));
router.post('/admin-login', authLimiter, asyncHandler((request, response) => signIn(request, response, true)));

router.post(
  '/login/send-otp',
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).sendLoginOtp(
      authRepository(request),
      loginOtpSendSchema.parse(request.body)
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/login/verify-otp',
  otpLimiter,
  asyncHandler(async (request, response) => {
    const session = await authService(request).verifyLoginOtp(
      authRepository(request),
      loginOtpVerifySchema.parse(request.body),
      {
        userAgent: userAgent(request),
        priorToken: request.cookies?.elara_session || '',
      }
    );
    setSessionCookies(response, session);
    response.json({
      success: true,
      message: 'Signed in.',
      profile: session.user,
      isAdmin: session.role === 'ADMIN',
    });
  })
);

router.post(
  '/refresh',
  requireAuth,
  asyncHandler(async (request, response) => {
    const session = await authService(request).rotateSession(
      authRepository(request),
      request.user,
      request.sessionTokenHash,
      userAgent(request)
    );
    setSessionCookies(response, session);
    response.json({ success: true, message: 'Session rotated.' });
  })
);

router.post(
  '/logout',
  asyncHandler(async (request, response) => {
    await authService(request).revokeSession(
      authRepository(request),
      request.cookies?.elara_session
    );
    clearSessionCookies(response);
    response.status(204).end();
  })
);

router.post(
  '/forgot-password',
  authLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).startPasswordReset(
      authRepository(request),
      passwordResetStartSchema.parse(request.body)
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/reset-password',
  otpLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).finishPasswordReset(
      authRepository(request),
      resetPasswordSchema.parse(request.body)
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (request, response) => {
    const result = await authService(request).changePassword(
      authRepository(request),
      request.user,
      changePasswordSchema.parse(request.body)
    );
    clearSessionCookies(response);
    response.json({ success: true, ...result });
  })
);

router.post(
  '/bootstrap-admin',
  authLimiter,
  asyncHandler(async (request, response) => {
    const result = await authService(request).bootstrapAdmin(
      authRepository(request),
      bootstrapAdminSchema.parse(request.body)
    );
    response.json({ success: true, message: 'The first administrator has been provisioned.', profile: result });
  })
);

router.get(
  '/me',
  optionalAuth,
  asyncHandler(async (request, response) => {
    if (!request.user) {
      response.json({ success: true, authenticated: false, profile: null, isAdmin: false });
      return;
    }
    response.json({
      success: true,
      authenticated: true,
      profile: safeUser(request.user),
      profilePhotoUrl: await getProfilePhotoUrl(request.user.profilePhoto, request.user.userId),
      isAdmin: request.user.role === 'ADMIN',
    });
  })
);

router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (request, response) => {
    const profile = await authService(request).updateProfile(
      authRepository(request),
      request.user.userId,
      profileSchema.parse(request.body)
    );
    response.json({ success: true, profile });
  })
);

router.post(
  '/me/profile-photo',
  requireAuth,
  profilePhotoLimiter,
  profilePhotoUpload.single('photo'),
  asyncHandler(async (request, response) => {
    if (!request.file) {
      throw new AppError(400, 'Choose a profile photo to upload.', 'PROFILE_PHOTO_REQUIRED');
    }
    const repository = authRepository(request);
    const previousPhoto = request.user.profilePhoto || null;
    const uploadedPhoto = await uploadProfilePhoto(request.user.userId, request.file);
    try {
      const profile = await authService(request).updateProfilePhoto(
        repository,
        request.user.userId,
        uploadedPhoto
      );
      if (previousPhoto?.key) {
        try {
          await deleteProfilePhoto(previousPhoto.key, request.user.userId);
        } catch (error) {
          console.warn('Previous profile photo cleanup failed.', { code: error?.code, name: error?.name });
        }
      }
      const profilePhotoUrl = await getProfilePhotoUrl(uploadedPhoto, request.user.userId);
      response.status(200).json({ success: true, profile, profilePhotoUrl });
    } catch (error) {
      try {
        await deleteProfilePhoto(uploadedPhoto.key, request.user.userId);
      } catch (cleanupError) {
        console.warn('Uncommitted profile photo cleanup failed.', {
          code: cleanupError?.code,
          name: cleanupError?.name,
        });
      }
      throw error;
    }
  })
);

router.delete(
  '/me/profile-photo',
  requireAuth,
  profilePhotoLimiter,
  asyncHandler(async (request, response) => {
    const repository = authRepository(request);
    const previousPhoto = request.user.profilePhoto || null;
    const profile = await authService(request).updateProfilePhoto(
      repository,
      request.user.userId,
      null
    );
    if (previousPhoto?.key) {
      await deleteProfilePhoto(previousPhoto.key, request.user.userId);
    }
    response.json({ success: true, profile, profilePhotoUrl: null });
  })
);

router.post(
  '/me/change-phone',
  requireAuth,
  asyncHandler(async (request, response) => {
    const { phoneNumber, currentPassword } = phoneChangeSchema.parse(request.body);
    const result = await authService(request).requestPhoneChange(
      authRepository(request),
      request.user,
      phoneNumber,
      currentPassword
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/me/verify-phone-change',
  requireAuth,
  asyncHandler(async (request, response) => {
    const { code } = verifyCodeOnlySchema.parse(request.body);
    const profile = await authService(request).verifyPhoneChange(
      authRepository(request),
      request.user,
      code
    );
    response.json({ success: true, message: 'Mobile number updated.', profile });
  })
);

router.post(
  '/me/change-email',
  requireAuth,
  asyncHandler(async (request, response) => {
    const { email, currentPassword } = emailChangeSchema.parse(request.body);
    const result = await authService(request).requestEmailChange(
      authRepository(request),
      request.user,
      email,
      currentPassword
    );
    response.json({ success: true, ...result });
  })
);

router.post(
  '/me/verify-email-change',
  requireAuth,
  asyncHandler(async (request, response) => {
    const { code } = verifyCodeOnlySchema.parse(request.body);
    const profile = await authService(request).verifyEmailChange(
      authRepository(request),
      request.user,
      code
    );
    response.json({ success: true, message: 'Email address updated.', profile });
  })
);

export default router;
