import app from './app.js';
import { environment } from './config/environment.js';

const PORT = environment.port;

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Hotel Elara server configured on port ${PORT} (${environment.nodeEnv})`);
  });
}
