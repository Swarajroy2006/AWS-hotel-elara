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
import contentRoutes from './routes/content-routes.js';
import chatbotRoutes from './routes/chatbot-routes.js';
import { recognizeText as defaultChatbotService } from './chatbot/services/lex-runtime.js';
import { sendContactInquiry as defaultSendContactInquiry } from './services/email-service.js';
import { defaultRefundProvider } from './services/refund-provider.js';
import { AppError } from './utils/app-error.js';
import { errorFields, logger, requestId } from './utils/logger.js';
import { runWithRequestContext } from './observability/request-context.js';
import {
  metricsRegistry,
  normalizeRoutePattern,
  recordHttpInFlight,
  recordHttpRequest,
} from './observability/metrics.js';
import { errorAggregator } from './observability/error-aggregator.js';
import { triggerAlertSafely } from './observability/alerts.js';
import { getProviderStatuses, verifyReadiness } from './observability/health.js';

export function createApp({
  repository = createRepository(),
  authService = defaultAuthService,
  paymentService = defaultRazorpayService,
  testOtpService = defaultTestOtpService,
  testEmailOtpService = defaultTestEmailOtpService,
  sendContactInquiry = defaultSendContactInquiry,
  refundProvider = defaultRefundProvider,
  chatbotService = defaultChatbotService,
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
  app.locals.refundProvider = refundProvider;
  app.locals.chatbotService = chatbotService;
  app.locals.metrics = { requests: 0, errors: 0, byStatus: {}, totalLatencyMs: 0 };

  app.use((request, response, next) => {
    const startedAt = process.hrtime.bigint();
    request.id = requestId(request);
    request._startedAt = startedAt;
    response.setHeader('X-Request-Id', request.id);
    recordHttpInFlight(1);

    let finalized = false;
    const finalize = () => {
      if (finalized) return;
      finalized = true;
      recordHttpInFlight(-1);

      const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const route = normalizeRoutePattern(request);
      const statusCode = response.writableEnded ? response.statusCode : 499;
      const metrics = request.app.locals.metrics;
      metrics.requests += 1;
      metrics.totalLatencyMs += latencyMs;
      metrics.byStatus[statusCode] = (metrics.byStatus[statusCode] || 0) + 1;
      if (statusCode >= 500) metrics.errors += 1;

      recordHttpRequest({
        method: request.method,
        route,
        statusCode,
        durationMs: latencyMs,
      });

      logger.info('http.request', {
        requestId: request.id,
        method: request.method,
        route,
        path: request.path,
        status: statusCode,
        latencyMs: Math.round(latencyMs * 100) / 100,
      });

      if (request.path.startsWith('/api/auth') || request.path.startsWith('/api/bookings')) {
        logger.audit('security_or_booking.request', {
          requestId: request.id,
          area: request.path.startsWith('/api/auth') ? 'authentication' : 'booking',
          action: `${request.method} ${route}`,
          status: statusCode,
          userId: request.user?.userId,
        });
      }

      if (latencyMs >= environment.observability.latencyMsThreshold) {
        triggerAlertSafely({
          alertName: 'elevated_latency',
          severity: 'warning',
          metricValue: Math.round(latencyMs * 100) / 100,
          threshold: environment.observability.latencyMsThreshold,
          dedupeKey: route,
          requestId: request.id,
          remediationHint: 'Inspect DynamoDB operation latency and downstream provider response times.',
          metadata: { route, method: request.method, statusCode },
        });
      }

      if (statusCode >= 500) {
        const totalReq = metricsRegistry.getCounterTotal('http_requests_total');
        const total5xx = metricsRegistry.getCounterTotal('http_5xx_total');
        const rate = totalReq > 0 ? total5xx / totalReq : 0;
        if (totalReq >= 10 && rate >= environment.observability.fiveXxRateThreshold) {
          triggerAlertSafely({
            alertName: 'elevated_5xx_rate',
            severity: 'critical',
            metricValue: Math.round(rate * 10000) / 10000,
            threshold: environment.observability.fiveXxRateThreshold,
            dedupeKey: 'global',
            requestId: request.id,
            remediationHint: 'Inspect /api/admin/operations/errors and recent http.error logs by requestId.',
            metadata: { totalRequests: totalReq, fiveXxCount: total5xx },
          });
        }
      }
    };

    response.on('finish', finalize);
    response.on('close', finalize);

    runWithRequestContext({ requestId: request.id, method: request.method, route: request.path }, () => {
      next();
    });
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
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'script-src': ["'self'", 'https://checkout.razorpay.com'],
          'frame-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
          'connect-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
        },
      },
    })
  );
  app.use(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '1mb' }),
    razorpayWebhookRoutes
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.get('/api/health/live', (_request, response) => response.json({ success: true, status: 'ok' }));
  app.get('/api/health/ready', async (request, response) => {
    const [dataStore, providers] = await Promise.all([
      verifyReadiness({ repository: request.app.locals.repository }),
      getProviderStatuses(),
    ]);
    const checks = {
      application: { status: 'ok' },
      dataStore: {
        status: dataStore.status,
        type: dataStore.type,
        lastCheckMs: dataStore.lastCheckMs,
        ...(dataStore.errorCode ? { errorCode: dataStore.errorCode } : {}),
      },
      email: { status: providers.email.status, provider: providers.email.provider },
      sms: { status: providers.sms.status, provider: providers.sms.provider },
      s3: { status: providers.s3.configured ? 'configured' : 'not_configured' },
      cloudinary: { status: providers.cloudinary.configured ? 'configured' : 'not_configured' },
    };
    const ready = dataStore.status === 'ok';
    response.status(ready ? 200 : 503).json({ success: ready, status: ready ? 'ready' : 'not_ready', checks });
  });
  app.get('/api/health', async (_request, response) => {
    const live = { success: true, status: 'ok', dataStore: environment.dataStore, emailEnabled: environment.email.enabled };
    response.json(live);
  });
  app.use('/api', requireTrustedOrigin);
  app.use('/api/auth', authRoutes);
  app.use('/api/test-otp', testOtpRoutes);
  app.use('/api/test-email-otp', testEmailOtpRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/assets', assetRoutes);
  app.use('/api/contact', contactRoutes);
  app.use('/api/content', contentRoutes);
  app.use('/api/chatbot', chatbotRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((_request, _response, next) => {
    next(new AppError(404, 'The requested API route does not exist.', 'ROUTE_NOT_FOUND'));
  });

  app.use((error, request, response, _next) => {
    if (response.headersSent) return;
    const latencyMs = request._startedAt
      ? Number(process.hrtime.bigint() - request._startedAt) / 1e6
      : null;
    const route = normalizeRoutePattern(request);

    if (error instanceof ZodError) {
      errorAggregator.record({
        code: 'VALIDATION_FAILED',
        name: 'ZodError',
        route,
        method: request.method,
        operation: 'validation',
        statusCode: 400,
        message: 'One or more fields are invalid.',
        latencyMs,
        requestId: request.id,
      });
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
      errorAggregator.record({
        code: 'IMAGE_TOO_LARGE',
        name: 'MulterError',
        route,
        method: request.method,
        operation: 'upload',
        statusCode: 413,
        message: `Profile photos must be ${maximumMegabytes} MB or smaller.`,
        latencyMs,
        requestId: request.id,
      });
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

    errorAggregator.record({
      code,
      name: error?.name || 'Error',
      route,
      method: request.method,
      operation: route.split('/').filter(Boolean)[1] || 'http',
      statusCode: status,
      message,
      latencyMs,
      requestId: request.id,
    });

    if (status >= 500) {
      const loggedError = error instanceof AppError && error.code.startsWith('RAZORPAY_')
        ? { name: error.name, code: error.code, message: error.message }
        : error.cause || error;
      logger.error('http.error', { requestId: request.id, route, httpStatusCode: status, ...errorFields(loggedError) });
    }
    response.status(status).json({ success: false, error: { code, message } });
  });

  return app;
}

export default createApp();
