import { environment, validateProductionEnvironment } from './config/environment.js';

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
      console.warn('Email provider startup verification failed.', {
        code: error?.code,
        name: error?.name,
      });
    }
  }
  const server = app.listen(environment.port, () => {
    console.info(`Hotel Elara API listening on port ${environment.port} (${environment.nodeEnv}); email provider ${emailProviderStatus}`);
  });
  server.on('error', (error) => {
    console.error('Hotel Elara API failed to start.', error);
    process.exitCode = 1;
  });
}
