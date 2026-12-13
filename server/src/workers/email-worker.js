import { createRepository } from '../repositories/index.js';
import { environment } from '../config/environment.js';
import { dispatchPendingEmailEvents } from '../services/email-outbox-service.js';
import { logger } from '../utils/logger.js';

export async function runEmailWorker({ repository = createRepository(), once = false } = {}) {
  let stopping = false; const stop = () => { stopping = true; };
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
  while (!stopping) { try { await dispatchPendingEmailEvents(repository, { limit: environment.email.workerBatchSize, concurrency: environment.email.workerConcurrency, workerId: `email-worker-${process.pid}` }); } catch (error) { logger.error('email.worker_failed', { errorCode: error?.code || 'WORKER_ERROR', message: String(error?.message || '').slice(0, 256) }); } if (once) break; await new Promise((resolve) => setTimeout(resolve, environment.email.workerPollMs)); }
}
if (process.argv[1]?.endsWith('email-worker.js')) runEmailWorker().catch(() => { process.exitCode = 1; });
