# Operations and Monitoring Guide

## Health checks

- `GET /api/health/live`: process liveness only.
- `GET /api/health/ready`: DynamoDB connectivity/readiness plus cached external-provider status.
- `GET /api/admin/operations/health`: administrator-only detailed health and runtime metrics.
- `GET /api/admin/operations/errors`: grouped server errors.
- `GET /api/admin/operations/failed-payments`: safe failed-payment reporting.

Readiness means the application can reach its required datastore; it does not mean every optional provider is fully operational.

## Logging and observability

The Express server emits structured JSON events with request IDs. Relevant event families include HTTP requests/errors, DynamoDB operation timings/failures, email/SMS provider activity, audit events and alerts. Never log credentials, cookies, OTPs, payment secrets, raw provider URLs or guest PII.

In-process metrics and error aggregation are instance-local and may reset on serverless cold starts. Use centralized hosting/AWS log collection for durable history.

## Incident triage

1. Check liveness and readiness.
2. Record the response's `X-Request-Id`.
3. Inspect the admin operations dashboard and grouped error records.
4. Correlate structured logs by request ID.
5. Check DynamoDB operation type/index and provider failure category.
6. Separate application failures from external-provider outages.

## DynamoDB issues

- Conditional failures can be normal when concurrent clients request the same room-night.
- Throttling requires inspection of table and index metrics.
- Unprocessed batch keys must not be interpreted as unoccupied rooms.
- TTL is cleanup only; authorization, OTP expiry and booking-hold expiry are enforced in application code.

## Payments

The current payment integration is Test Mode only. A captured test payment is not real settlement. Do not use test payment status as proof that a real customer payment occurred.

## Rollback

Use the hosting provider's previous known-good deployment rollback. Revert environment changes separately and redeploy if a configuration change caused the incident. Do not delete DynamoDB, S3 or identity resources during application rollback.
