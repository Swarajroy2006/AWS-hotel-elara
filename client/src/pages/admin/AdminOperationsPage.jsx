import { useCallback, useEffect, useState } from 'react';
import {
  ArrowsClockwiseIcon,
  BookOpenIcon,
  CaretDownIcon,
  CaretUpIcon,
  DatabaseIcon,
  DeviceMobileIcon,
  EnvelopeIcon,
  PulseIcon,
  ShieldWarningIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import StatusBadge from '../../components/admin/StatusBadge.jsx';
import {
  getAdminFailedPayments,
  getAdminOperationsErrors,
  getAdminOperationsHealth,
} from '../../services/api/adminService.js';
import { formatCurrency } from '../../utils/formatters.js';

const POLL_INTERVAL_MS = 30000;

function statusTone(status) {
  if (status === 'ok' || status === 'verified' || status === 'configured') {
    return 'border-emerald-700/30 bg-emerald-50 text-emerald-900';
  }
  if (status === 'degraded') {
    return 'border-amber-700/30 bg-amber-50 text-amber-900';
  }
  if (status === 'disabled') {
    return 'border-elara-dark/20 bg-elara-ivory text-elara-muted';
  }
  return 'border-red-700/30 bg-red-50 text-red-900';
}

function formatTimestamp(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleString();
}

function AdminOperationsPage() {
  const [health, setHealth] = useState(null);
  const [errorsData, setErrorsData] = useState(null);
  const [failedPaymentsData, setFailedPaymentsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [runbookOpen, setRunbookOpen] = useState(false);

  const loadOperations = useCallback(async ({ forceProviderRefresh = false, background = false } = {}) => {
    if (!background) setLoading(true);
    else setRefreshing(true);
    setError('');

    try {
      const [nextHealth, nextErrors, nextFailedPayments] = await Promise.all([
        getAdminOperationsHealth(forceProviderRefresh ? { refresh: 'true' } : {}),
        getAdminOperationsErrors({ limit: 15 }),
        getAdminFailedPayments({ limit: 15 }),
      ]);
      setHealth(nextHealth);
      setErrorsData(nextErrors);
      setFailedPaymentsData(nextFailedPayments);
      setLastRefreshedAt(new Date().toISOString());
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.message ||
          'Operational health telemetry could not be loaded.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOperations();
  }, [loadOperations]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      loadOperations({ background: true });
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [autoRefresh, loadOperations]);

  if (loading && !health) {
    return (
      <section aria-label="Operational health loading" className="space-y-6">
        <LoadingSkeleton rows={6} />
      </section>
    );
  }

  if (error && !health) {
    return (
      <ErrorState
        title="Operations telemetry unavailable"
        message={error}
        onRetry={() => loadOperations()}
      />
    );
  }

  const req = health?.metrics?.requestSummary || {};
  const bookings = health?.metrics?.bookingSummary || {};
  const payments = health?.metrics?.paymentSummary || {};
  const otp = health?.metrics?.otpSummary || {};
  const dynamo = health?.metrics?.dynamodbSummary || {};
  const providers = health?.providers || {};
  const alerts = health?.alerts || {};
  const groupedErrors = errorsData?.items || [];
  const failedPayments = failedPaymentsData?.items || [];
  const hasDegradedProvider =
    providers.email?.status === 'degraded' ||
    providers.email?.status === 'unavailable' ||
    providers.sms?.status === 'degraded' ||
    providers.sms?.status === 'unavailable';

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b elara-hairline pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-ui text-xs uppercase tracking-[0.2em] text-elara-gold">
            Observability &amp; Operations
          </p>
          <h1 className="mt-1 font-display text-3xl text-elara-dark">
            System Health &amp; Telemetry
          </h1>
          <p className="mt-1 text-sm text-elara-muted">
            Environment: <span className="font-medium text-elara-dark">{health?.environment || 'unknown'}</span>
            {' · '}Node {health?.nodeVersion || '—'}
            {' · '}Uptime {health?.uptimeSeconds ?? 0}s
            {' · '}Last refreshed: {formatTimestamp(lastRefreshedAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            role="status"
            aria-label={`Overall system status: ${health?.status || 'unknown'}`}
            className={`inline-flex items-center gap-2 rounded-sm border px-3 py-1.5 font-ui text-xs uppercase tracking-[0.12em] ${statusTone(health?.status)}`}
          >
            <PulseIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>System: {health?.status || 'unknown'}</span>
          </span>

          <label className="flex items-center gap-2 text-xs text-elara-muted">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(event) => setAutoRefresh(event.target.checked)}
              className="rounded-sm border-elara-dark/30 text-elara-forest"
            />
            <span>Auto-refresh (30s)</span>
          </label>

          <button
            type="button"
            onClick={() => loadOperations({ forceProviderRefresh: true, background: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-sm border border-elara-forest/30 bg-white px-3.5 py-2 font-ui text-xs uppercase tracking-[0.12em] text-elara-forest hover:bg-elara-ivory disabled:opacity-60"
          >
            <ArrowsClockwiseIcon className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-sm border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          Refresh warning: {error}
        </div>
      )}

      {(hasDegradedProvider || alerts.activeAlertCount > 0 || health?.status !== 'ok') && (
        <div
          role="alert"
          aria-label="Active operational alerts"
          className="rounded-sm border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <div className="flex items-start gap-3">
            <WarningIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium">
                Active degraded-state indicators ({alerts.activeAlertCount || 0} recent alerts)
              </p>
              <p className="text-xs">
                {health?.dataStore?.status !== 'ok' && 'Data store readiness check is failing. '}
                {providers.email?.status === 'unavailable' && 'Email provider is unavailable. '}
                {providers.email?.status === 'degraded' && 'Email provider is experiencing errors. '}
                {providers.sms?.status === 'unavailable' && 'SMS provider is unavailable. '}
                {providers.sms?.status === 'degraded' && 'SMS provider is experiencing errors. '}
                Review provider status and recent grouped errors below.
              </p>
            </div>
          </div>
        </div>
      )}

      <p className="rounded-sm border elara-hairline bg-elara-ivory/70 px-4 py-2.5 text-xs text-elara-muted">
        Runtime-local notice: {health?.metrics?.note || 'In-process metrics reset when a serverless or Node.js instance restarts.'}
      </p>

      {/* HTTP Request & Latency Summary */}
      <section aria-labelledby="http-metrics-heading" className="space-y-3">
        <h2 id="http-metrics-heading" className="font-display text-xl text-elara-dark">
          HTTP Traffic &amp; Latency
        </h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          <div className="rounded-sm border elara-hairline bg-white p-4">
            <p className="font-ui text-[11px] uppercase tracking-[0.12em] text-elara-muted">Requests</p>
            <p className="mt-1 font-display text-2xl text-elara-dark">{req.totalRequests ?? 0}</p>
            <p className="mt-1 text-xs text-elara-muted">In-flight: {req.inFlightRequests ?? 0}</p>
          </div>
          <div className="rounded-sm border elara-hairline bg-white p-4">
            <p className="font-ui text-[11px] uppercase tracking-[0.12em] text-elara-muted">5xx Error Rate</p>
            <p className="mt-1 font-display text-2xl text-elara-dark">
              {((req.errorRate ?? 0) * 100).toFixed(2)}%
            </p>
            <p className="mt-1 text-xs text-elara-muted">5xx count: {req.fiveXxCount ?? 0}</p>
          </div>
          <div className="rounded-sm border elara-hairline bg-white p-4">
            <p className="font-ui text-[11px] uppercase tracking-[0.12em] text-elara-muted">4xx Client Errors</p>
            <p className="mt-1 font-display text-2xl text-elara-dark">{req.fourXxCount ?? 0}</p>
            <p className="mt-1 text-xs text-elara-muted">Validation / Auth</p>
          </div>
          <div className="rounded-sm border elara-hairline bg-white p-4">
            <p className="font-ui text-[11px] uppercase tracking-[0.12em] text-elara-muted">Avg Latency</p>
            <p className="mt-1 font-display text-2xl text-elara-dark">{req.avgLatencyMs ?? 0} ms</p>
            <p className="mt-1 text-xs text-elara-muted">p50: {req.p50LatencyMs ?? 0} ms</p>
          </div>
          <div className="rounded-sm border elara-hairline bg-white p-4">
            <p className="font-ui text-[11px] uppercase tracking-[0.12em] text-elara-muted">p95 Latency</p>
            <p className="mt-1 font-display text-2xl text-elara-dark">{req.p95LatencyMs ?? 0} ms</p>
            <p className="mt-1 text-xs text-elara-muted">p99: {req.p99LatencyMs ?? 0} ms</p>
          </div>
          <div className="rounded-sm border elara-hairline bg-white p-4">
            <p className="font-ui text-[11px] uppercase tracking-[0.12em] text-elara-muted">Alert Hooks</p>
            <p className="mt-1 font-display text-2xl text-elara-dark">
              {alerts.enabled ? 'Enabled' : 'Disabled'}
            </p>
            <p className="mt-1 text-xs text-elara-muted">
              {alerts.webhookConfigured ? `Host: ${alerts.webhookHost}` : 'No webhook set'}
            </p>
          </div>
        </div>
      </section>

      {/* Providers & Data Store */}
      <section aria-labelledby="providers-heading" className="space-y-3">
        <h2 id="providers-heading" className="font-display text-xl text-elara-dark">
          Infrastructure &amp; Provider Status
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <article className="rounded-sm border elara-hairline bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DatabaseIcon className="h-4 w-4 text-elara-forest" aria-hidden="true" />
                <h3 className="font-ui text-xs uppercase tracking-[0.12em] text-elara-dark">
                  Data Store ({health?.dataStore?.type || 'memory'})
                </h3>
              </div>
              <StatusBadge status={health?.dataStore?.status === 'ok' ? 'CONFIRMED' : 'FAILED'} />
            </div>
            <dl className="mt-3 space-y-1 text-xs text-elara-muted">
              <div className="flex justify-between">
                <dt>Last check</dt>
                <dd className="font-medium text-elara-dark">{health?.dataStore?.lastCheckMs ?? 0} ms</dd>
              </div>
              <div className="flex justify-between">
                <dt>DynamoDB ops</dt>
                <dd className="font-medium text-elara-dark">{dynamo.operations ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Avg / p95 latency</dt>
                <dd className="font-medium text-elara-dark">
                  {dynamo.avgLatencyMs ?? 0} / {dynamo.p95LatencyMs ?? 0} ms
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Error rate / Throttles</dt>
                <dd className="font-medium text-elara-dark">
                  {((dynamo.errorRate ?? 0) * 100).toFixed(1)}% / {dynamo.throttles ?? 0}
                </dd>
              </div>
            </dl>
          </article>

          <article className="rounded-sm border elara-hairline bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <EnvelopeIcon className="h-4 w-4 text-elara-forest" aria-hidden="true" />
                <h3 className="font-ui text-xs uppercase tracking-[0.12em] text-elara-dark">
                  Email ({providers.email?.provider || 'ses'})
                </h3>
              </div>
              <span className={`rounded-sm border px-2 py-0.5 font-ui text-[10px] uppercase tracking-[0.1em] ${statusTone(providers.email?.status)}`}>
                {providers.email?.status || 'unknown'}
              </span>
            </div>
            <dl className="mt-3 space-y-1 text-xs text-elara-muted">
              <div className="flex justify-between">
                <dt>Failures</dt>
                <dd className="font-medium text-elara-dark">{providers.email?.consecutiveFailures ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Last category</dt>
                <dd className="font-medium text-elara-dark">{providers.email?.lastFailureCategory || 'none'}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Last latency</dt>
                <dd className="font-medium text-elara-dark">
                  {providers.email?.lastLatencyMs !== null && providers.email?.lastLatencyMs !== undefined
                    ? `${providers.email.lastLatencyMs} ms`
                    : '—'}
                </dd>
              </div>
            </dl>
          </article>

          <article className="rounded-sm border elara-hairline bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DeviceMobileIcon className="h-4 w-4 text-elara-forest" aria-hidden="true" />
                <h3 className="font-ui text-xs uppercase tracking-[0.12em] text-elara-dark">
                  SMS (IndiaHost)
                </h3>
              </div>
              <span className={`rounded-sm border px-2 py-0.5 font-ui text-[10px] uppercase tracking-[0.1em] ${statusTone(providers.sms?.status)}`}>
                {providers.sms?.status || 'unknown'}
              </span>
            </div>
            <dl className="mt-3 space-y-1 text-xs text-elara-muted">
              <div className="flex justify-between">
                <dt>Failures</dt>
                <dd className="font-medium text-elara-dark">{providers.sms?.consecutiveFailures ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Last category</dt>
                <dd className="font-medium text-elara-dark">{providers.sms?.lastFailureCategory || 'none'}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Last latency</dt>
                <dd className="font-medium text-elara-dark">
                  {providers.sms?.lastLatencyMs !== null && providers.sms?.lastLatencyMs !== undefined
                    ? `${providers.sms.lastLatencyMs} ms`
                    : '—'}
                </dd>
              </div>
            </dl>
          </article>

          <article className="rounded-sm border elara-hairline bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-ui text-xs uppercase tracking-[0.12em] text-elara-dark">
                Media &amp; Assets
              </h3>
            </div>
            <dl className="mt-3 space-y-2 text-xs text-elara-muted">
              <div className="flex items-center justify-between">
                <dt>AWS S3</dt>
                <dd className={`rounded-sm border px-2 py-0.5 font-ui text-[10px] uppercase ${statusTone(providers.s3?.status)}`}>
                  {providers.s3?.status || 'disabled'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt>Cloudinary</dt>
                <dd className={`rounded-sm border px-2 py-0.5 font-ui text-[10px] uppercase ${statusTone(providers.cloudinary?.status)}`}>
                  {providers.cloudinary?.status || 'disabled'}
                </dd>
              </div>
            </dl>
          </article>
        </div>
      </section>

      {/* Domain Outcomes: Bookings, Payments, OTP */}
      <section aria-labelledby="domain-outcomes-heading" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <h2 id="domain-outcomes-heading" className="sr-only">
          Booking, payment, and OTP outcomes
        </h2>
        <article className="rounded-sm border elara-hairline bg-white p-5">
          <h3 className="font-display text-lg text-elara-dark">Booking Outcomes</h3>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <dt className="text-elara-muted">Created</dt>
            <dd className="text-right font-medium text-elara-dark">{bookings.created ?? 0}</dd>
            <dt className="text-elara-muted">Confirmed</dt>
            <dd className="text-right font-medium text-elara-dark">{bookings.confirmed ?? 0}</dd>
            <dt className="text-elara-muted">Cancelled</dt>
            <dd className="text-right font-medium text-elara-dark">{bookings.cancelled ?? 0}</dd>
            <dt className="text-elara-muted">Expired holds</dt>
            <dd className="text-right font-medium text-elara-dark">{bookings.expired ?? 0}</dd>
            <dt className="text-elara-muted">Rejected</dt>
            <dd className="text-right font-medium text-elara-dark">{bookings.rejected ?? 0}</dd>
            <dt className="text-elara-muted">Room unavailable</dt>
            <dd className="text-right font-medium text-elara-dark">{bookings.roomUnavailable ?? 0}</dd>
          </dl>
        </article>

        <article className="rounded-sm border elara-hairline bg-white p-5">
          <h3 className="font-display text-lg text-elara-dark">
            Payment &amp; Refund Outcomes
          </h3>
          <p className="mt-0.5 text-[11px] text-elara-muted">
            Simulated / Test Mode only — no real funds captured.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <dt className="text-elara-muted">Attempts</dt>
            <dd className="text-right font-medium text-elara-dark">{payments.attempts ?? 0}</dd>
            <dt className="text-elara-muted">Successes</dt>
            <dd className="text-right font-medium text-elara-dark">{payments.successes ?? 0}</dd>
            <dt className="text-elara-muted">Failures</dt>
            <dd className="text-right font-medium text-elara-dark">{payments.failures ?? 0}</dd>
            <dt className="text-elara-muted">Retries</dt>
            <dd className="text-right font-medium text-elara-dark">{payments.retries ?? 0}</dd>
            <dt className="text-elara-muted">Refunds (OK / Fail)</dt>
            <dd className="text-right font-medium text-elara-dark">
              {payments.refundSuccesses ?? 0} / {payments.refundFailures ?? 0}
            </dd>
          </dl>
        </article>

        <article className="rounded-sm border elara-hairline bg-white p-5">
          <h3 className="font-display text-lg text-elara-dark">OTP Delivery Outcomes</h3>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <dt className="text-elara-muted">Requests</dt>
            <dd className="text-right font-medium text-elara-dark">{otp.requests ?? 0}</dd>
            <dt className="text-elara-muted">Verified</dt>
            <dd className="text-right font-medium text-elara-dark">{otp.verificationSuccesses ?? 0}</dd>
            <dt className="text-elara-muted">Verification failed</dt>
            <dd className="text-right font-medium text-elara-dark">{otp.verificationFailures ?? 0}</dd>
            <dt className="text-elara-muted">Expired</dt>
            <dd className="text-right font-medium text-elara-dark">{otp.expired ?? 0}</dd>
            <dt className="text-elara-muted">Rate limited</dt>
            <dd className="text-right font-medium text-elara-dark">{otp.rateLimited ?? 0}</dd>
            <dt className="text-elara-muted">Delivery failures</dt>
            <dd className="text-right font-medium text-elara-dark">{otp.deliveryFailures ?? 0}</dd>
          </dl>
        </article>
      </section>

      {/* Failed Payments Table */}
      <section aria-labelledby="failed-payments-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="failed-payments-heading" className="font-display text-xl text-elara-dark">
              Failed Payments Monitor
            </h2>
            <p className="text-xs text-elara-muted">
              Safe operational metadata only. Simulated payments are explicitly labeled as SIMULATED.
            </p>
          </div>
          <span className="text-xs text-elara-muted">
            Total: {failedPaymentsData?.total ?? failedPayments.length}
          </span>
        </div>

        {failedPayments.length === 0 ? (
          <EmptyState
            title="No failed payments recorded"
            message="Recent booking payment attempts have not recorded any failures."
          />
        ) : (
          <div className="overflow-x-auto rounded-sm border elara-hairline bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b elara-hairline bg-elara-ivory/60 font-ui uppercase tracking-[0.1em] text-elara-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">Booking Ref</th>
                  <th scope="col" className="px-4 py-3">Mode</th>
                  <th scope="col" className="px-4 py-3">Amount</th>
                  <th scope="col" className="px-4 py-3">Failure Code</th>
                  <th scope="col" className="px-4 py-3">Retries</th>
                  <th scope="col" className="px-4 py-3">Request ID</th>
                  <th scope="col" className="px-4 py-3">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y elara-hairline">
                {failedPayments.map((item) => (
                  <tr key={item.bookingId}>
                    <td className="px-4 py-3 font-medium text-elara-dark">{item.bookingReference}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-sm border border-elara-forest/20 bg-elara-ivory px-2 py-0.5 font-ui text-[10px] uppercase">
                        {item.isSimulated ? 'SIMULATED' : item.paymentMode}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {item.amount !== null ? formatCurrency(item.amount, item.currency) : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-red-800">{item.failureCode}</td>
                    <td className="px-4 py-3">{item.retryCount}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-elara-muted">
                      {item.requestId || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-elara-muted">
                      {formatTimestamp(item.updatedAt || item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Grouped Errors */}
      <section aria-labelledby="grouped-errors-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldWarningIcon className="h-5 w-5 text-elara-forest" aria-hidden="true" />
            <h2 id="grouped-errors-heading" className="font-display text-xl text-elara-dark">
              Recent Grouped Errors
            </h2>
          </div>
          <span className="text-xs text-elara-muted">
            Groups: {errorsData?.totalGroups ?? groupedErrors.length}
          </span>
        </div>

        {groupedErrors.length === 0 ? (
          <EmptyState
            title="No aggregated errors"
            message="No 4xx or 5xx errors have been aggregated in this runtime."
          />
        ) : (
          <div className="overflow-x-auto rounded-sm border elara-hairline bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b elara-hairline bg-elara-ivory/60 font-ui uppercase tracking-[0.1em] text-elara-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">Error Code</th>
                  <th scope="col" className="px-4 py-3">Route</th>
                  <th scope="col" className="px-4 py-3">Severity</th>
                  <th scope="col" className="px-4 py-3">Count</th>
                  <th scope="col" className="px-4 py-3">Last Request ID</th>
                  <th scope="col" className="px-4 py-3">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y elara-hairline">
                {groupedErrors.map((item) => (
                  <tr key={`${item.errorCode}-${item.method}-${item.route}-${item.operation}`}>
                    <td className="px-4 py-3 font-mono text-[11px] font-medium text-elara-dark">
                      {item.errorCode}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {item.method} {item.route}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-sm border px-2 py-0.5 font-ui text-[10px] uppercase ${
                          item.severity === 'critical'
                            ? 'border-red-300 bg-red-50 text-red-900'
                            : 'border-amber-300 bg-amber-50 text-amber-900'
                        }`}
                      >
                        {item.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium">{item.count}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-elara-muted">
                      {item.lastRequestId || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-elara-muted">
                      {formatTimestamp(item.lastSeen)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Operational Runbook Quick Reference */}
      <section aria-labelledby="runbook-heading" className="rounded-sm border elara-hairline bg-white">
        <button
          type="button"
          onClick={() => setRunbookOpen((prev) => !prev)}
          aria-expanded={runbookOpen}
          className="flex w-full items-center justify-between px-5 py-4 text-left"
        >
          <div className="flex items-center gap-2.5">
            <BookOpenIcon className="h-4 w-4 text-elara-forest" aria-hidden="true" />
            <h2 id="runbook-heading" className="font-display text-lg text-elara-dark">
              Operational Runbook Quick Reference
            </h2>
          </div>
          {runbookOpen ? (
            <CaretUpIcon className="h-4 w-4 text-elara-muted" aria-hidden="true" />
          ) : (
            <CaretDownIcon className="h-4 w-4 text-elara-muted" aria-hidden="true" />
          )}
        </button>
        {runbookOpen && (
          <div className="space-y-2 border-t elara-hairline px-5 py-4 text-xs text-elara-muted">
            <p>
              Full runbook: <code className="font-mono text-elara-dark">docs/operations/observability-runbook.md</code>
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Liveness vs readiness: check <code className="font-mono">/api/health/live</code> and <code className="font-mono">/api/health/ready</code>.</li>
              <li>Trace user reports by searching logs for the response <code className="font-mono">X-Request-Id</code> header.</li>
              <li>Disable degraded email safely with <code className="font-mono">EMAIL_ENABLED=false</code>; disable SMS test page with <code className="font-mono">INDIAHOST_OTP_TEST_PAGE_ENABLED=false</code>.</li>
              <li>Never copy OTPs, cookies, Authorization headers, API keys, or guest emails/phones into incident tickets.</li>
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

export default AdminOperationsPage;
