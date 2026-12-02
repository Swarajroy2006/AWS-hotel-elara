import app from './app.js';
import { environment } from './config/environment.js';

if (process.env.NODE_ENV !== 'test') {
  const server = app.listen(environment.port, () => {
    console.info(`Hotel Elara API listening on port ${environment.port} (${environment.nodeEnv})`);
  });
  server.on('error', (error) => {
    console.error('Hotel Elara API failed to start.', error);
    process.exitCode = 1;
  });
}
