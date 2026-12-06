import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { environment } from './config/environment.js';
import { createRepository } from './repositories/index.js';
import { authService as defaultAuthService } from './services/auth-service.js';
import { razorpayService as defaultRazorpayService } from './services/razorpay-service.js';
import {
  testEmailOtpService as defaultTestEmailOtpService,
  testOtpService as defaultTestOtpService,
} from './services/otp-test-service.js';
import { requireTrustedOrigin } from './middleware/csrf.js';
import authRoutes from './routes/auth-routes.js';
import testOtpRoutes from './routes/otp-test-routes.js';
import testEmailOtpRoutes from './routes/email-otp-test-routes.js';
import roomRoutes from './routes/room-routes.js';
import bookingRoutes from './routes/booking-routes.js';
import razorpayWebhookRoutes from './routes/razorpay-webhook-routes.js';
import adminRoutes from './routes/admin-routes.js';
import assetRoutes from './routes/asset-routes.js';
import { AppError } from './utils/app-error.js';

export function createApp({
  repository = createRepository(),
  authService = defaultAuthService,
  paymentService = defaultRazorpayService,
  testOtpService = defaultTestOtpService,
  testEmailOtpService = defaultTestEmailOtpService,
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', environment.nodeEnv === 'production' ? 1 : false);
  app.locals.repository = repository;
  app.locals.authRepository = repository;
  app.locals.authService = authService;
  app.locals.paymentService = paymentService;
  app.locals.testOtpService = testOtpService;
  app.locals.testEmailOtpService = testEmailOtpService;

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
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'script-src': ["'self'", 'https://checkout.razorpay.com'],
        'frame-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
        'connect-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
      },
    },
  }));
  app.use((request, response, next) => {
    const startedAt = Date.now();
    response.on('finish', () => {
      console.info(`${request.method} ${response.statusCode} ${Date.now() - startedAt}ms`);
    });
    next();
  });
  app.use(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '1mb' }),
    razorpayWebhookRoutes
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', requireTrustedOrigin);

  app.get('/api/health', (_request, response) => {
    response.json({
      success: true,
      status: 'ok',
      dataStore: environment.dataStore,
      emailEnabled: environment.email.enabled,
    });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/test-otp', testOtpRoutes);
  app.use('/api/test-email-otp', testEmailOtpRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/assets', assetRoutes);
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
      const maximumMegabytes = Math.max(1, Math.ceil(environment.cloudinary.profilePhotoMaxBytes / 1048576));
      response.status(413).json({
        success: false,
        error: { code: 'IMAGE_TOO_LARGE', message: `Profile photos must be ${maximumMegabytes} MB or smaller.` },
      });
      return;
    }

    const status = error instanceof AppError ? error.status : 500;
    const code = error instanceof AppError ? error.code : 'INTERNAL_ERROR';
    const message = error instanceof AppError
      ? error.message
      : 'An unexpected server error occurred. Please try again.';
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
