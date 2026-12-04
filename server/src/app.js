import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { environment } from './config/environment.js';
import { createRepository } from './repositories/index.js';
import authRoutes from './routes/auth-routes.js';
import roomRoutes from './routes/room-routes.js';
import bookingRoutes from './routes/booking-routes.js';
import adminRoutes from './routes/admin-routes.js';
import { AppError } from './utils/app-error.js';

export function createApp({ repository = createRepository() } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', environment.nodeEnv === 'production' ? 1 : false);
  app.locals.repository = repository;

  app.use(
    cors({
      credentials: true,
      origin(origin, callback) {
        if (!origin || environment.clientOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'This origin is not allowed.', 'CORS_ORIGIN_DENIED'));
      },
    })
  );
  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use((request, response, next) => {
    const startedAt = Date.now();
    response.on('finish', () => {
      console.info(`${request.method} ${response.statusCode} ${Date.now() - startedAt}ms`);
    });
    next();
  });

  app.get('/api/health', (_request, response) => {
    response.json({
      success: true,
      status: 'ok',
      dataStore: environment.dataStore,
    });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((_request, _response, next) => {
    next(new AppError(404, 'The requested API route does not exist.', 'ROUTE_NOT_FOUND'));
  });

  app.use((error, _request, response, _next) => {
    if (response.headersSent) return;
    if (error instanceof ZodError) {
      response.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'One or more fields are invalid.',
          fields: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      });
      return;
    }

    if (error?.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE') {
      response.status(413).json({
        success: false,
        error: { code: 'IMAGE_TOO_LARGE', message: 'Room images must be 5 MB or smaller.' },
      });
      return;
    }

    const cognitoErrors = {
      NotAuthorizedException: [401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.'],
      UserNotFoundException: [401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.'],
      UserNotConfirmedException: [403, 'ACCOUNT_UNVERIFIED', 'Verify your email address before signing in.'],
      UserNotEnabledException: [403, 'ACCOUNT_DISABLED', 'This account is disabled. Contact an administrator.'],
      PasswordResetRequiredException: [409, 'PASSWORD_RESET_REQUIRED', 'Reset your password before signing in.'],
      UsernameExistsException: [409, 'ACCOUNT_EXISTS', 'An account already exists for this email address.'],
      CodeMismatchException: [400, 'INVALID_VERIFICATION_CODE', 'The verification code is incorrect.'],
      ExpiredCodeException: [400, 'VERIFICATION_CODE_EXPIRED', 'The verification code has expired. Request a new code.'],
      InvalidPasswordException: [400, 'PASSWORD_POLICY', 'The password does not meet the configured requirements.'],
      TooManyRequestsException: [429, 'AUTH_THROTTLED', 'Cognito is temporarily throttling sign-in. Wait before trying again.'],
      TooManyFailedAttemptsException: [429, 'AUTH_THROTTLED', 'Cognito has temporarily limited sign-in attempts. Wait before trying again.'],
      LimitExceededException: [429, 'AUTH_THROTTLED', 'Cognito is temporarily throttling sign-in. Wait before trying again.'],
    };
    const cognitoError = cognitoErrors[error?.name];
    const status = error instanceof AppError ? error.status : cognitoError?.[0] || 500;
    const code = error instanceof AppError ? error.code : cognitoError?.[1] || 'INTERNAL_ERROR';
    const message =
      error instanceof AppError
        ? error.message
        : cognitoError?.[2] || 'An unexpected server error occurred. Please try again.';
    if (status >= 500) {
      const loggedError = error.cause || error;
      console.error('Request failed.', {
        name: loggedError.name,
        code: loggedError.Code || loggedError.code,
        httpStatusCode: loggedError.$metadata?.httpStatusCode,
        requestId: loggedError.$metadata?.requestId,
      });
    }
    response.status(status).json({ success: false, error: { code, message } });
  });

  return app;
}

export default createApp();
