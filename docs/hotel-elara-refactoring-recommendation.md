# Hotel Elara — Refactoring Recommendation

## Recommendation

Keep Hotel Elara as a modular monolith and refactor in vertical, behavior-preserving slices. The first slice should separate booking orchestration from payment verification/webhooks. Do not begin with a repository rewrite or a frontend-wide folder move.

## Why this order

The booking/payment file is the highest-risk and highest-value boundary: it currently mixes quotes, booking creation, payment retry/verification, invoice generation, notifications, admin test payments, and Razorpay webhooks. Routes and tests already expose these responsibilities as separate behaviors, while `booking-domain.js` already provides reusable domain rules. Splitting this boundary improves clarity without changing deployment, persistence, or API contracts.

## Current baseline

- Clean working tree at inspection time.
- React/Vite client and Express server in one workspace.
- DynamoDB and memory repositories selected through `server/src/repositories/index.js`.
- Existing single-table DynamoDB transactions and room-night holds are safety-critical.
- Razorpay is Test Mode only.
- Current target sizes: DynamoDB repository 2,836 lines; booking/payment service 1,491; memory repository 1,416; auth service 1,060; content service 932; largest client page/component targets 1,303/799/784 lines.
- `npm test` ran 186 server tests: 142 passed and 44 failed with `fetch failed` from HTTP integration requests. This looks environment/harness-related because many unit/provider tests passed, but it must be investigated and recorded before using the suite as a refactoring gate. The client suite was not reached because the root script stopped after the server command failed.

## Phase 1 — Booking/payment extraction

### Add

```text
server/src/modules/bookings/booking-service.js
server/src/modules/bookings/booking-query-service.js
server/src/modules/bookings/booking-availability-service.js
server/src/modules/bookings/booking-modification-service.js
server/src/modules/bookings/booking-cancellation-service.js
server/src/modules/bookings/booking-invoice-service.js
server/src/modules/payments/payment-service.js
server/src/modules/payments/payment-verification-service.js
server/src/modules/payments/payment-webhook-service.js
server/src/modules/payments/payment-test-service.js
server/src/modules/notifications/booking-notification-service.js
```

### Change carefully

```text
server/src/routes/booking-routes.js
server/src/routes/admin-routes.js
server/src/routes/razorpay-webhook-routes.js
server/src/services/booking-payment-service.js  # temporary compatibility facade
server/tests/booking.test.js
server/tests/booking-lifecycle.test.js
server/tests/razorpay.test.js
server/tests/admin-operations.test.js
server/tests/api.test.js
server/tests/server-harness.js                  # only if baseline harness diagnosis requires it
docs/architecture/overview.md
docs/architecture/data-flow.md
```

### Leave untouched in Phase 1

```text
server/src/repositories/dynamodb-repository.js
server/src/repositories/memory-repository.js
server/src/repositories/index.js
server/src/services/booking-domain.js
server/src/config/environment.js
server/src/middleware/auth.js
server/src/observability/*
client/src/*
```

The compatibility facade should re-export or delegate the old function names while routes migrate one group at a time. Remove it only when `rg` confirms there are no remaining imports and all focused tests pass.

## Dependency flow

```text
HTTP routes
  -> booking/payment application services
  -> booking domain rules + repository contract
  -> memory or DynamoDB adapter

Payment application services
  -> Razorpay adapter

Booking application services
  -> notification service
  -> email/SMS adapters
```

Routes should not call repositories directly. Domain rules should not know HTTP or provider details. Payment verification must remain server-side and must retain order/amount/currency checks and webhook deduplication.

## Phase 2 — Repository boundary

Only after Phase 1 is stable, introduce explicit repository contracts and matching adapters:

```text
server/src/repositories/contracts/
  booking-repository.js
  payment-repository.js
  room-repository.js
  user-repository.js
  content-repository.js
  audit-repository.js

server/src/repositories/dynamodb/
  booking-repository.js
  payment-repository.js
  room-repository.js
  user-repository.js
  content-repository.js
  audit-repository.js

server/src/repositories/memory/
  booking-repository.js
  payment-repository.js
  room-repository.js
  user-repository.js
  content-repository.js
  audit-repository.js
```

Use the current monolithic adapters as the behavioral reference. Extract by method groups, not by guessed entity names. Preserve all key builders, index names, pagination cursors, conditional writes, transactional actions, and cloning/redaction behavior.

## Phase 3 — Authentication and content

Split `auth-service.js` only after its current route and test matrix is mapped. Suggested boundaries are registration, login, OTP, session, password, profile, crypto, and normalizers. Split `content-service.js` into public projection/read behavior and admin editing/status-transition behavior, retaining the existing content schemas and cache behavior.

## Phase 4 — Frontend extraction

Extract from `GuestAccountPage.jsx`, `ContentForm.jsx`, and `BookingSearchBar.jsx` only around tested UI responsibilities. Keep route-level composition and behavior stable. Add focused tests for each extracted component before deleting inline code. Do not introduce a state-management library merely to make files smaller.

## Feature backlog, separate from refactoring

These are product/operations recommendations, not prerequisites for the refactor:

- seasonal/weekend pricing, promo codes, extra services, upgrades, waitlists, and group bookings;
- invoices, booking modification history, notifications, loyalty, reviews, multilingual content, and currency display;
- staff roles, audit-log UI, revenue/occupancy exports, publishing workflow, provider health, and retry tools;
- idempotency keys, background workers, API versioning, OpenAPI client generation, contract tests, Playwright coverage, caching, and feature flags.

Prioritize only after the refactoring phases reduce coupling and the baseline integration-test issue is understood.

## Acceptance gates for every phase

- Working tree changes are intentional and documented.
- No public route or response contract changes.
- Focused unit and integration tests pass.
- Memory and DynamoDB behavior remain aligned.
- `npm run lint` and `npm run build` pass.
- Payment, auth, authorization, transaction, redaction, and idempotency invariants are covered.
- Documentation names the new dependency direction.
- A rollback point exists before the next phase.
