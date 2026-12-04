import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

const cognitoConfigured =
  Boolean(environment.cognito.userPoolId) && Boolean(environment.cognito.clientId);
export const accessTokenVerifier = cognitoConfigured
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

export async function verifyAccessToken(token) {
  if (!accessTokenVerifier) {
    throw new AppError(503, 'Authentication is not configured for this deployment.', 'AUTH_NOT_CONFIGURED');
  }

  try {
    return await accessTokenVerifier.verify(token);
  } catch {
    throw new AppError(401, 'Your session is invalid or has expired. Sign in again.', 'INVALID_SESSION');
  }
}

export function isAdminUser(user) {
  const groups = user?.['cognito:groups'];
  return Array.isArray(groups) && groups.includes(environment.cognito.adminGroup);
}

export async function requireAuth(request, _response, next) {
  const token = getToken(request);
  if (!token) return next(new AppError(401, 'Sign in to continue.', 'AUTH_REQUIRED'));

  try {
    request.user = await verifyAccessToken(token);
    request.accessToken = token;
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function optionalAuth(request, response, next) {
  if (!getToken(request)) return next();
  return requireAuth(request, response, next);
}

export function requireAdmin(request, _response, next) {
  if (!isAdminUser(request.user)) {
    return next(new AppError(403, 'Administrator access is required.', 'ADMIN_REQUIRED'));
  }
  return next();
}

export function isCognitoConfigured() {
  return cognitoConfigured;
}
