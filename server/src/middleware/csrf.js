import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireTrustedOrigin(request, _response, next) {
  if (safeMethods.has(request.method)) return next();
  const origin = request.get('origin');
  if (environment.nodeEnv === 'test' && !origin) return next();
  if (!origin || !environment.clientOrigins.includes(origin)) {
    return next(new AppError(403, 'This request origin is not allowed.', 'CSRF_ORIGIN_DENIED'));
  }
  return next();
}
