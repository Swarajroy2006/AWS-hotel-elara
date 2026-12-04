import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { isAdminUser, optionalAuth, requireAuth, verifyAccessToken } from '../middleware/auth.js';
import { environment } from '../config/environment.js';
import {
  confirmRegistration,
  finishPasswordReset,
  getAccessToken,
  getProfile,
  login,
  refreshSession,
  register,
  revokeSession,
  startPasswordReset,
  updateProfile,
} from '../services/auth-service.js';
import {
  emailPasswordSchema,
  emailSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
  verifySignupSchema,
} from '../validators/schemas.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication requests were made from this network. Wait 15 minutes before trying again.',
    },
  },
});

const cookieOptions = (path, maxAge) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path,
  maxAge,
});

function setSessionCookies(response, session, username) {
  response.cookie(
    'elara_access',
    session.AccessToken,
    cookieOptions('/api', Math.max(1000, (session.ExpiresIn || 3600) * 1000))
  );
  if (session.RefreshToken) {
    response.cookie('elara_refresh', session.RefreshToken, cookieOptions('/api/auth', 30 * 86400000));
    response.cookie('elara_username', username, cookieOptions('/api/auth', 30 * 86400000));
  } else {
    response.clearCookie('elara_refresh', cookieOptions('/api/auth'));
    response.clearCookie('elara_username', cookieOptions('/api/auth'));
  }
}

function clearSessionCookies(response) {
  response.clearCookie('elara_access', cookieOptions('/api'));
  response.clearCookie('elara_refresh', cookieOptions('/api/auth'));
  response.clearCookie('elara_username', cookieOptions('/api/auth'));
}

router.post(
  '/register',
  loginLimiter,
  asyncHandler(async (request, response) => {
    const result = await register(registerSchema.parse(request.body));
    response.status(201).json({ success: true, ...result });
  })
);

router.post(
  '/confirm',
  loginLimiter,
  asyncHandler(async (request, response) => {
    const result = await confirmRegistration(verifySignupSchema.parse(request.body));
    response.json({ success: true, ...result });
  })
);

router.post(
  '/login',
  loginLimiter,
  asyncHandler(async (request, response) => {
    const credentials = emailPasswordSchema.parse(request.body);
    const session = await login(credentials);
    setSessionCookies(response, session, session.username);
    response.json({ success: true, message: 'Signed in.' });
  })
);

router.post(
  '/admin-login',
  loginLimiter,
  asyncHandler(async (request, response) => {
    const credentials = emailPasswordSchema.parse(request.body);
    const session = await login(credentials);
    const claims = await verifyAccessToken(session.AccessToken);
    if (!isAdminUser(claims)) {
      throw new AppError(
        403,
        'This account does not have administrator access. Use Guest Login instead.',
        'ADMIN_REQUIRED'
      );
    }
    setSessionCookies(response, session, session.username);
    response.json({ success: true, message: 'Administrator signed in.' });
  })
);

router.post(
  '/refresh',
  loginLimiter,
  asyncHandler(async (request, response) => {
    const session = await refreshSession(
      request.cookies?.elara_refresh,
      request.cookies?.elara_username
    );
    setSessionCookies(response, session, request.cookies.elara_username);
    response.json({ success: true, message: 'Session refreshed.' });
  })
);

router.post(
  '/logout',
  asyncHandler(async (request, response) => {
    try {
      await revokeSession(request.cookies?.elara_refresh);
    } finally {
      clearSessionCookies(response);
    }
    response.status(204).end();
  })
);

router.post(
  '/forgot-password',
  loginLimiter,
  asyncHandler(async (request, response) => {
    const result = await startPasswordReset(emailSchema.parse(request.body).email);
    response.json({ success: true, ...result });
  })
);

router.post(
  '/reset-password',
  loginLimiter,
  asyncHandler(async (request, response) => {
    const result = await finishPasswordReset(resetPasswordSchema.parse(request.body));
    response.json({ success: true, ...result });
  })
);

router.get(
  '/me',
  optionalAuth,
  asyncHandler(async (request, response) => {
    if (!request.user) {
      response.json({ success: true, authenticated: false, profile: null, groups: [], isAdmin: false });
      return;
    }
    const profile = await getProfile(getAccessToken(request));
    const groups = request.user['cognito:groups'] || [];
    response.json({
      success: true,
      authenticated: true,
      profile,
      groups,
      isAdmin: groups.includes(environment.cognito.adminGroup),
    });
  })
);

router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (request, response) => {
    const fields = profileSchema.parse(request.body);
    if (Object.keys(fields).length === 0) {
      throw new AppError(400, 'Provide at least one profile field to update.', 'EMPTY_UPDATE');
    }
    const profile = await updateProfile(getAccessToken(request), fields);
    response.json({ success: true, profile });
  })
);

export default router;
