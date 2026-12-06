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
import contactRoutes from './routes/contact-routes.js';
import { sendContactInquiry as defaultSendContactInquiry } from './services/email-service.js';
import { AppError } from './utils/app-error.js';
import { errorFields, logger, requestId } from './utils/logger.js';

export function createApp({
  repository = createRepository(),
  authService = defaultAuthService,
  paymentService = defaultRazorpayService,
  testOtpService = defaultTestOtpService,
  testEmailOtpService = defaultTestEmailOtpService,
  sendContactInquiry = defaultSendContactInquiry,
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
  app.locals.sendContactInquiry = sendContactInquiry;
  app.locals.metrics = { requests: 0, errors: 0, byStatus: {}, totalLatencyMs: 0 };

  app.use((request, response, next) => {
    const startedAt = process.hrtime.bigint();
    request.id = requestId(request);
    response.setHeader('X-Request-Id', request.id);
    response.on('finish', () => {
      const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const metrics = request.app.locals.metrics;
      metrics.requests += 1;
      metrics.totalLatencyMs += latencyMs;
      metrics.byStatus[response.statusCode] = (metrics.byStatus[response.statusCode] || 0) + 1;
      if (response.statusCode >= 500) metrics.errors += 1;
      logger.info('http.request', {
        requestId: request.id,
        method: request.method,
        path: request.path,
        status: response.statusCode,
        latencyMs: Math.round(latencyMs * 100) / 100,
      });
      if (request.path.startsWith('/api/auth') || request.path.startsWith('/api/bookings')) {
        logger.audit('security_or_booking.request', {
          requestId: request.id,
          area: request.path.startsWith('/api/auth') ? 'authentication' : 'booking',
          action: `${request.method} ${request.path}`,
          status: response.statusCode,
          userId: request.user?.userId,
        });
      }
    });
    next();
  });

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
  app.use('/api', requireTrustedOrigin);
  app.get('/api/health/live', (_request, response) => response.json({ success: true, status: 'ok' }));
  app.get('/api/health/ready', async (request, response) => {
    const checks = {
      application: { status: 'ok' },
      dataStore: { status: 'unknown', type: environment.dataStore },
      email: { status: environment.email.enabled ? 'configured' : 'disabled', provider: environment.email.provider },
      s3: { status: environment.s3.bucketName ? 'configured' : 'not_configured' },
      cloudinary: { status: environment.cloudinary.cloudName ? 'configured' : 'not_configured' },
    };
    try {
      checks.dataStore.status = (await request.app.locals.repository.healthCheck?.()) === false ? 'unhealthy' : 'ok';
    } catch (error) {
      checks.dataStore = { status: 'unhealthy', type: environment.dataStore, ...errorFields(error) };
    }
    const ready = checks.dataStore.status === 'ok';
    response.status(ready ? 200 : 503).json({ success: ready, status: ready ? 'ready' : 'not_ready', checks });
  });
  app.get('/api/health', async (request, response) => {
    const live = { success: true, status: 'ok', dataStore: environment.dataStore, emailEnabled: environment.email.enabled };
    response.json(live);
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
  app.use('/api/contact', contactRoutes);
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
      logger.error('http.error', { requestId: _request.id, httpStatusCode: status, ...errorFields(loggedError) });
    }
    response.status(status).json({ success: false, error: { code, message } });
  });

  return app;
}

export default createApp();
