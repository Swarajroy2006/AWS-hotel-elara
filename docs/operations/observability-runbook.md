# Hotel Elara — Observability & Operational Runbook

This runbook documents how to monitor, diagnose, and respond to incidents in the Hotel Elara Express API (`server/`) and React/Vite frontend (`client/`), deployed on Vercel with DynamoDB, AWS S3, Cloudinary, Email (SES / Brevo SMTP / Brevo API), and SMS (IndiaHost).

---

## 1. Determining Whether the API Is Live or Ready

- **Liveness (`GET /api/health/live`)**:
  - Lightweight check returning `{ success: true, status: "ok" }` with HTTP `200`.
  - Does **not** call DynamoDB or external providers. If this fails, the Node.js / Vercel serverless runtime itself is not responding.
- **Readiness (`GET /api/health/ready`)**:
  - Verifies DynamoDB connectivity via `DescribeTableCommand` with a `3000ms` timeout (`DATASTORE_HEALTH_TIMEOUT`) and reports cached provider statuses (`email`, `sms`, `s3`, `cloudinary`).
  - Returns HTTP `200` (`status: "ready"`) when the data store is healthy, or HTTP `503` (`status: "not_ready"`) if DynamoDB is unreachable or timed out.
  - External email/SMS provider degradation is surfaced in `checks.email.status` / `checks.sms.status` without marking the entire API unready unless the data store itself is unhealthy.
- **Detailed Admin Snapshot (`GET /api/admin/operations/health`)**:
  - Admin-only endpoint (requires `elara_session` cookie + `ADMIN` role).
  - Returns `status` (`ok` | `degraded` | `unavailable`), process uptime, Node.js version, environment, runtime-local metrics summary, DynamoDB health check timing, provider statuses (`configured` | `verified` | `degraded` | `unavailable` | `disabled`), and alert hook configuration.
  - Pass `?refresh=true` to bypass the `OBSERVABILITY_PROVIDER_HEALTH_CACHE_TTL_MS` (default `60000ms`) cache and actively verify the email provider.

---

## 2. Investigating Elevated 5xx Errors

1. Open `/admin/operations` in the Admin portal or query `GET /api/admin/operations/errors?severity=critical`.
2. Note the grouped `errorCode`, `route`, `count`, `lastRequestId`, and `lastSeen`.
3. Search structured JSON logs (Vercel Logs / CloudWatch / Datadog / Loki) for `event: "http.error"` or `requestId: "<lastRequestId>"`.
4. Check `errorCategory` in `dynamodb.command_failed` logs if the 5xx originates from storage.
5. Note: In-process metrics (`http_5xx_total`, `http_requests_total`) and `ErrorAggregator` groups are **runtime-local** and reset on serverless cold starts. Always correlate with centralized log streams for historical trends.

---

## 3. Investigating High Latency

1. Check `GET /api/admin/operations/health` -> `metrics.requestSummary` (`avgLatencyMs`, `p50LatencyMs`, `p95LatencyMs`, `p99LatencyMs`) and `metrics.dynamodbSummary` (`avgLatencyMs`, `p95LatencyMs`).
2. Search logs for `event: "alert.triggered"` with `alertName: "elevated_latency"`, or filter `http.request` logs where `latencyMs >= OBSERVABILITY_LATENCY_MS_THRESHOLD` (default `2000ms`).
3. Compare `http.request` latency against:
   - `dynamodb.command` `durationMs`
   - `email.send` / `email.verify` `latencyMs`
   - `IndiaHost OTP provider request` `requestDurationMs`
4. If latency is isolated to `/api/health/ready`, check DynamoDB `DescribeTable` timing and `OBSERVABILITY_PROVIDER_HEALTH_CACHE_TTL_MS`.

---

## 4. Investigating DynamoDB Throttling or Conditional Failures

- **Throttling (`dynamodb_throttles_total`)**:
  - Search logs for `event: "dynamodb.command_failed"` with `errorCategory: "throttling"`.
  - Check `command`, `operationGroup`, `indexUsed`, and `awsRequestId` (safe to share with AWS Support).
  - Verify DynamoDB table capacity mode / GSI (`GSI1`, `GSI2`, `GSI3`) consumption in the AWS Console.
- **Conditional Failures (`dynamodb_conditional_failures_total`)**:
  - `ConditionalCheckFailedException` / `TransactionCanceledException` are normal under concurrent room holds (`ROOM_UNAVAILABLE`), expired holds (`PAYMENT_HOLD_EXPIRED`), or duplicate idempotent confirmations.
  - A spike on `TransactWrite` in `booking` operations usually indicates contention on popular room-nights or clients retrying expired holds.
- **Batch Unprocessed Keys (`dynamodb_unprocessed_keys_total`)**:
  - Indicates `BatchGetCommand` returned `UnprocessedKeys` requiring exponential backoff retries.

---

## 5. Investigating Failed or Stuck Payments

1. Query `GET /api/admin/operations/failed-payments` (supports `from`, `to`, `paymentStatus`, `failureCode`, `bookingStatus`, `limit`, `offset`) or view the **Failed Payments Monitor** on `/admin/operations`.
2. Note: Viewing this endpoint writes an `OPERATIONS_FAILED_PAYMENTS_VIEWED` audit log entry.
3. Inspect `bookingReference`, `paymentMode` (`SIMULATED` vs `RAZORPAY_TEST`), `failureCode`, `retryCount`, `requestId`, and `holdExpiresAt`.
4. Use `requestId` to trace the exact `payment.simulated_failed` or `http.error` log entry.
5. If a guest's hold expired (`PAYMENT_HOLD_EXPIRED`), the room-night reservations (`ROOM#<roomId>` / `NIGHT#YYYY-MM-DD`) are released automatically; the guest must create a new booking.

---

## 6. Investigating Email Delivery Failures

1. Check `GET /api/admin/operations/health` -> `providers.email` (`provider`: `ses` | `brevo-smtp` | `brevo-api`, `status`, `consecutiveFailures`, `lastFailureCategory`).
2. Search logs for `event: "email.send_failed"` or `event: "email.verify_failed"`.
3. Interpret `failureCategory`:
   - `configuration`: Missing/invalid `SMTP_FROM`, `BREVO_API_KEY`, or SMTP host/port/secure mismatch (port `587` requires `secure=false`; port `465` requires `secure=true`).
   - `authentication`: Invalid `BREVO_API_KEY` or SMTP credentials (`EAUTH`).
   - `rate_limited`: Provider returned HTTP `429`.
   - `timeout` / `network`: Outbound connection to Brevo API (`api.brevo.com`) or SMTP host timed out or failed DNS/TLS.
4. Click **Refresh** on `/admin/operations` (`?refresh=true`) after fixing configuration to re-verify the provider.

---

## 7. Investigating SMS / IndiaHost Failures

1. Check `GET /api/admin/operations/health` -> `providers.sms` (`status`, `consecutiveFailures`, `lastFailureCategory`).
2. Search logs for `IndiaHost OTP provider request` and inspect `providerCategory`, `httpStatus`, `responseCategory`, `networkErrorCategory`, and `requestDurationMs`.
3. Common categories:
   - `invalid_credentials`: Check `INDIAHOST_OTP_USERNAME` and `INDIAHOST_OTP_KEY`.
   - `insufficient_balance`: Recharge the IndiaHost account.
   - `empty_response` / `unexpected_response` on HTTP `200`: Provider accepted or timed out upstream; reported as `unconfirmed`.
   - `timeout` / `dns_failure` / `tls_failure` / `network_failure`: Check `INDIAHOST_OTP_API_URL` and `INDIAHOST_OTP_TIMEOUT_SECONDS` (default `10`).

---

## 8. Investigating OTP Verification Failures

1. Check `metrics.otpSummary` on `/admin/operations` (`requests`, `verificationSuccesses`, `verificationFailures`, `expired`, `rateLimited`, `deliveryFailures`).
2. High `expired` (`otp_expired_total`): Check `AUTH_OTP_TTL_SECONDS` / `EMAIL_OTP_EXPIRY_SECONDS` (default `300s`) and email/SMS delivery latency (`otp_delivery_duration_ms`).
3. High `rateLimited` (`otp_rate_limited_total`): Guests hitting `AUTH_OTP_RESEND_COOLDOWN_SECONDS` (`180s`), `EMAIL_OTP_RESEND_COOLDOWN_SECONDS` (`60s`), or `AUTH_OTP_MAX_ATTEMPTS` (`5`).
4. `repeated_otp_delivery_failures` alert: Indicates upstream email/SMS provider outage affecting OTP delivery.

---

## 9. Using Request IDs to Trace a User Report

1. Every API response includes an `X-Request-Id` header (either the validated incoming `X-Request-Id` matching `/^[A-Za-z0-9._:-]{1,100}$/` or a server-generated UUIDv4).
2. Ask the user or QA engineer for the `X-Request-Id` header (or `lastRequestId` from `/admin/operations`).
3. Search logs for `"requestId":"<id>"`. Because `requestId` is propagated via `AsyncLocalStorage` (`server/src/observability/request-context.js`), all `http.request`, `http.error`, `dynamodb.command`, `email.*`, `otp.*`, `alert.*`, and `audit` events for that request share the same `requestId`.

---

## 10. Interpreting Simulated Payment Statuses

- Hotel Elara currently runs with **simulated / Test Mode payments only** (`PAYMENT_MODE=test`).
- `paymentStatus: "SIMULATED"` and `paymentMode: "SIMULATED"` mean **no real money was charged or captured**.
- `paymentStatus: "CAPTURED"` in `RAZORPAY_TEST` mode means a Razorpay **Test Mode** (`rzp_test_*`) payment was verified.
- Simulated confirmations must never be treated as real funds settled in accounting or reconciliation.

---

## 11. Disabling a Degraded Provider Safely

- **Email**: Set `EMAIL_ENABLED=false` in the server environment and redeploy/restart. Email-dependent flows will fail explicitly with `EMAIL_DELIVERY_DISABLED` (`503`) without crashing the API; `/api/health/ready` remains `ready` if DynamoDB is healthy.
- **SMS Test Page**: Set `INDIAHOST_OTP_TEST_PAGE_ENABLED=false` to disable `/api/test-otp/*` and `/api/test-email-otp/*`.
- **SMS Auth**: Set `AUTH_REQUIRE_MOBILE_VERIFICATION=false` (default) so email/password flows continue if IndiaHost is unavailable.
- **Observability / Alerts**:
  - Set `OBSERVABILITY_ALERTS_ENABLED=false` to silence webhook alerts while keeping metrics/logs active.
  - Set `OBSERVABILITY_METRICS_ENABLED=false` to disable metric emission.
  - Set `OBSERVABILITY_ENABLED=false` to disable the observability layer safely (request IDs and core `http.request` logging remain intact).

---

## 12. Rotating Provider Credentials

1. Update the secret in your deployment environment (Vercel / AWS Secrets):
   - Auth/OTP HMAC: `AUTH_HMAC_SECRET` (minimum 32 bytes; rotating invalidates active sessions and pending OTPs)
   - Email: `BREVO_API_KEY` or `BREVO_SMTP_KEY` or `SMTP_PASS`
   - SMS: `INDIAHOST_OTP_KEY`
   - Payments (Test Mode): `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - Media: `CLOUDINARY_API_SECRET`, AWS IAM credentials for S3/DynamoDB
2. Redeploy or restart the server instances.
3. Trigger `GET /api/admin/operations/health?refresh=true` to confirm `email` status returns to `verified` / `configured`.

---

## 13. Testing Alert Hooks

1. Set `OBSERVABILITY_ALERTS_ENABLED=true` and `OBSERVABILITY_ALERT_WEBHOOK_URL=https://your-webhook-endpoint.example/hook` (or a local test HTTP listener in development).
2. Lower a threshold temporarily (for example, `OBSERVABILITY_LATENCY_MS_THRESHOLD=10` or `OBSERVABILITY_FAILED_PAYMENT_THRESHOLD=1`) and `OBSERVABILITY_ALERT_COOLDOWN_SECONDS=5`.
3. Trigger a failed simulated payment or slow request and verify:
   - `alert.triggered` and `alert.delivery_succeeded` appear in structured logs.
   - Your webhook receives JSON with `alertName`, `severity`, `environment`, `timestamp`, `metricValue`, `threshold`, `requestId`, and `remediationHint`.
   - Even if the webhook URL is unreachable or returns `500`, the user-facing API request **never fails** (`alert.delivery_failed` is logged instead).
4. Supported external integrations (via generic JSON webhook or log-based routing): Slack Incoming Webhooks, PagerDuty Events API (via lightweight relay), Opsgenie, or AWS SNS / EventBridge.

---

## 14. Data That Must NEVER Be Copied into Tickets or Logs

- Cookies (`elara_session`), `Authorization` headers, CSRF tokens (`X-CSRF-Token`)
- OTP codes, password hashes, HMAC secrets (`AUTH_HMAC_SECRET`)
- Provider credentials (`INDIAHOST_OTP_KEY`, `BREVO_API_KEY`, `SMTP_PASS`, `BREVO_SMTP_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CLOUDINARY_API_SECRET`)
- Full provider URLs containing query parameters (e.g. IndiaHost `?mobile=...&otp=...&key=...`)
- Raw request bodies or guest PII (email addresses, phone numbers, full names)

---

## 15. Escalation & Rollback Guidance

- **Escalation**:
  1. Triage severity using `/api/health/ready` and `/admin/operations`.
  2. Collect `X-Request-Id`, `awsRequestId` (for DynamoDB), `errorCode`, and `failureCategory` (redacted of PII/secrets).
  3. Escalate DynamoDB/S3 issues with `awsRequestId` to AWS Support; escalate Brevo/IndiaHost outages to the respective provider status/support team.
- **Rollback**:
  - On Vercel, use **Instant Rollback** in the Vercel Dashboard to revert to the previous known-good deployment.
  - If a configuration change caused the outage (e.g. invalid `EMAIL_PROVIDER` or `OBSERVABILITY_ALERT_WEBHOOK_URL`), revert the environment variable and trigger a redeployment.
