import { environment, validateProductionEnvironment } from './config/environment.js';

if (process.env.NODE_ENV !== 'test') {
  validateProductionEnvironment();
  const { default: app } = await import('./app.js');
  const server = app.listen(environment.port, () => {
    console.info(`Hotel Elara API listening on port ${environment.port} (${environment.nodeEnv})`);
  });
  server.on('error', (error) => {
    console.error('Hotel Elara API failed to start.', error);
    process.exitCode = 1;
  });
}
