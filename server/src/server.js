import { environment, validateProductionEnvironment } from './config/environment.js';

if (process.env.NODE_ENV !== 'test') {
  validateProductionEnvironment();
  const { default: app } = await import('./app.js');
  let smtpStatus = 'disabled';
  if (environment.email.enabled) {
    try {
      const { verifySmtpConnection } = await import('./services/email-service.js');
      await verifySmtpConnection();
      smtpStatus = 'verified';
    } catch (error) {
      smtpStatus = 'unavailable';
      console.warn('SES SMTP startup verification failed.', {
        code: error?.code,
        name: error?.name,
      });
    }
  }
  const server = app.listen(environment.port, () => {
    console.info(`Hotel Elara API listening on port ${environment.port} (${environment.nodeEnv}); SMTP ${smtpStatus}`);
  });
  server.on('error', (error) => {
    console.error('Hotel Elara API failed to start.', error);
    process.exitCode = 1;
  });
}
