import { environment, validateProductionEnvironment } from './config/environment.js';
import { errorFields, logger } from './utils/logger.js';

if (process.env.NODE_ENV !== 'test') {
  validateProductionEnvironment();
  const { default: app } = await import('./app.js');
  let emailProviderStatus = 'disabled';
  if (environment.email.enabled) {
    try {
      const { verifyEmailProvider } = await import('./services/email-service.js');
      await verifyEmailProvider();
      emailProviderStatus = 'verified';
    } catch (error) {
      emailProviderStatus = 'unavailable';
      logger.warn('email.provider_verification_failed', errorFields(error));
    }
  }
  const server = app.listen(environment.port, () => {
    logger.info('server.started', { port: environment.port, environment: environment.nodeEnv, emailProviderStatus });
  });
  server.on('error', (error) => {
    logger.error('server.start_failed', errorFields(error));
    process.exitCode = 1;
  });
}
