import { createHash, timingSafeEqual } from 'node:crypto';
import { environment } from '../config/environment.js';
import { authService } from '../services/auth-service.js';
import { AppError } from '../utils/app-error.js';

const unsafeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function equalHash(expected, supplied) {
  const expectedBuffer = Buffer.from(expected || '');
  const suppliedBuffer = Buffer.from(supplied || '');
  return expectedBuffer.length === suppliedBuffer.length &&
    expectedBuffer.length > 0 &&
    timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function sessionToken(request) {
  return request.cookies?.elara_session || null;
}

function csrfIsValid(request, session) {
  const cookieToken = request.cookies?.elara_csrf;
  const headerToken = request.get('x-csrf-token');
  if (!cookieToken || !headerToken || cookieToken !== headerToken) return false;
  return equalHash(session.csrfHash, hash(headerToken));
}

export function isAdminUser(user) {
  return user?.role === 'ADMIN';
}

export async function requireAuth(request, _response, next) {
  const token = sessionToken(request);
  if (!token) return next(new AppError(401, 'Sign in to continue.', 'AUTH_REQUIRED'));

  try {
    const repository = request.app.locals.authRepository;
    const service = request.app.locals.authService || authService;
    const session = await service.getSession(repository, token);
    const nowEpoch = Math.floor(Date.now() / 1000);
    if (!session || session.revokedAt || session.expiresAtEpoch <= nowEpoch) {
      return next(new AppError(401, 'Your session is invalid or has expired. Sign in again.', 'INVALID_SESSION'));
    }

    const user = await repository.getUserById(session.userId);
    if (
      !user ||
      user.accountStatus !== 'ACTIVE' ||
      (user.authVersion || 0) !== (session.authVersion || 0)
    ) {
      return next(new AppError(401, 'Your session is invalid or has expired. Sign in again.', 'INVALID_SESSION'));
    }
    if (unsafeMethods.has(request.method) && !csrfIsValid(request, session)) {
      return next(new AppError(403, 'The request could not be verified. Reload and try again.', 'CSRF_INVALID'));
    }

    const lastActivityEpoch = Math.floor(new Date(session.lastActivityAt).getTime() / 1000);
    if (nowEpoch - lastActivityEpoch >= 300) {
      await repository.touchSession(session.tokenHash, new Date().toISOString());
    }
    request.user = user;
    request.session = session;
    request.sessionTokenHash = session.tokenHash;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function optionalAuth(request, response, next) {
  if (!sessionToken(request)) return next();
  return requireAuth(request, response, next);
}

export function requireAdmin(request, _response, next) {
  if (!isAdminUser(request.user)) {
    return next(new AppError(403, 'Administrator access is required.', 'ADMIN_REQUIRED'));
  }
  return next();
}
