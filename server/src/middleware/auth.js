import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

const cognitoConfigured =
  Boolean(environment.cognito.userPoolId) && Boolean(environment.cognito.clientId);
const accessTokenVerifier = cognitoConfigured
  ? CognitoJwtVerifier.create({
      userPoolId: environment.cognito.userPoolId,
      clientId: environment.cognito.clientId,
      tokenUse: 'access',
    })
  : null;

function getToken(request) {
  const authorization = request.get('authorization');
  if (authorization?.startsWith('Bearer ')) return authorization.slice(7);
  return request.cookies?.elara_access || null;
}

export async function requireAuth(request, _response, next) {
  const token = getToken(request);
  if (!token) return next(new AppError(401, 'Sign in to continue.', 'AUTH_REQUIRED'));
  if (!accessTokenVerifier) {
    return next(new AppError(503, 'Authentication is not configured for this deployment.', 'AUTH_NOT_CONFIGURED'));
  }

  try {
    request.user = await accessTokenVerifier.verify(token);
    request.accessToken = token;
    return next();
  } catch {
    return next(new AppError(401, 'Your session is invalid or has expired. Sign in again.', 'INVALID_SESSION'));
  }
}

export async function optionalAuth(request, response, next) {
  if (!getToken(request)) return next();
  return requireAuth(request, response, next);
}

export function requireAdmin(request, _response, next) {
  const groups = request.user?.['cognito:groups'];
  if (!Array.isArray(groups) || !groups.includes(environment.cognito.adminGroup)) {
    return next(new AppError(403, 'Administrator access is required.', 'ADMIN_REQUIRED'));
  }
  return next();
}

export function isCognitoConfigured() {
  return cognitoConfigured;
}
