# Hotel Elara — Safe Refactoring and Recommendation Prompt

You are working on Hotel Elara, a React 18/Vite frontend and Node.js/Express API in a modular monolith. The repository uses DynamoDB in production and a seeded in-memory adapter for development/tests. It includes authentication, OTP, sessions, CSRF, role checks, rooms, availability, bookings, Razorpay Test Mode, admin operations, editorial content, S3/Cloudinary media, email/SMS, chatbot, observability, and extensive tests.

## Mission

Improve maintainability by splitting oversized modules into clear domain boundaries while preserving behavior. Keep the application as a modular monolith. Do not introduce network microservices, a new database, new tables, or a deployment migration unless explicitly requested.

## Repository facts to verify before acting

- Root scripts are in `package.json`; server scripts are in `server/package.json`; client scripts are in `client/package.json`.
- Current large targets are approximately: `server/src/repositories/dynamodb-repository.js` 2,836 lines, `server/src/services/booking-payment-service.js` 1,491, `server/src/repositories/memory-repository.js` 1,416, `server/src/services/auth-service.js` 1,060, `server/src/services/content-service.js` 932, `client/src/pages/booking/GuestAccountPage.jsx` 1,303, `client/src/components/admin/content/ContentForm.jsx` 799, and `client/src/components/booking/BookingSearchBar.jsx` 784.
- Booking routes and admin routes import the combined booking/payment service directly.
- `server/src/services/booking-domain.js` already contains shared pricing, cancellation, invoice, and normalization rules.
- `server/src/repositories/index.js` selects the memory or DynamoDB adapter. Preserve this seam.
- The DynamoDB design is a single-table design with transactional room-night holds. Preserve key formats, indexes, conditional writes, and transaction limits.
- Razorpay is Test Mode only. Never expose payment secrets or create a live-payment path.
- The API owns validation, authorization, business rules, provider calls, and persistence access. The browser must not bypass the API.

## Non-negotiable safety rules

1. Inspect the full relevant dependency graph, route registration, exports, tests, and documentation before editing.
2. Check `git status` first and preserve all user changes.
3. Do not change public routes, HTTP methods, request bodies, response envelopes, status codes, error codes, cookie behavior, security headers, or redaction behavior unless explicitly requested.
4. Do not change DynamoDB key construction, index names, transaction semantics, conditional expressions, hold expiry behavior, or payment idempotency.
5. Keep memory and DynamoDB adapters behaviorally equivalent.
6. Keep external providers behind adapters. Domain code must not import Razorpay, AWS SDK clients, Cloudinary, SMTP, SMS, or Lex directly.
7. Keep routes/controllers thin; keep validation in validators; keep persistence in repositories; keep rules in domain/application services.
8. Do not delete the original implementation until all imports are migrated and focused tests pass.
9. Prefer small, reversible commits or phases. Do not perform a mass rename or mass move.
10. Do not add speculative features while refactoring. Record feature ideas separately as backlog recommendations.

## Required workflow

### Phase A — Baseline and map

- Read `README.md`, `docs/architecture/*`, `docs/api/*`, relevant route/service/repository files, and all tests for the selected area.
- Capture exports, import consumers, dependency direction, environment assumptions, repository methods, provider calls, and invariants.
- Run the narrowest relevant tests first. Record failures separately as pre-existing, environment-related, or introduced.
- Produce a file-level change plan before modifying code.

### Phase B — Extract without changing behavior

- Create new modules with explicit named exports.
- Move one responsibility at a time.
- Preserve function signatures first; improve naming or interfaces only in a later phase.
- Update imports and route wiring incrementally.
- Keep compatibility exports where they reduce migration risk.
- Avoid barrel files when they hide dependencies or create cycles.

### Phase C — Verify and document

- Run focused unit tests, integration tests, client tests where affected, lint, and build.
- Test success, validation failure, authorization failure, provider failure, duplicate requests, concurrency-sensitive booking behavior, and idempotency.
- Compare public API behavior before and after.
- Update architecture/data-flow documentation only after the code is verified.
- Report files added, changed, removed, commands run, failures, and remaining debt.

## Recommended first target: booking and payment

Start with `server/src/services/booking-payment-service.js`, but keep the existing public exports available during migration. Use a structure such as:

```text
server/src/modules/bookings/
  booking-service.js
  booking-query-service.js
  booking-availability-service.js
  booking-modification-service.js
  booking-cancellation-service.js
  booking-invoice-service.js
  booking-domain.js          # only if a module-level boundary is needed
  booking-validator.js        # only if existing schemas are intentionally relocated

server/src/modules/payments/
  payment-service.js
  payment-verification-service.js
  payment-webhook-service.js
  payment-test-service.js

server/src/modules/notifications/
  booking-notification-service.js
```

Map existing exports before moving them:

- `quoteBooking` → booking quote/application service
- `createBooking` → booking creation/application service
- `modifyBooking` → booking modification service
- `retryBookingPayment` → payment service
- `verifyBookingPayment` → payment verification service
- `processRazorpayWebhook` → payment webhook service
- `generateBookingInvoice` → invoice service
- confirmation/reminder functions → notification service
- admin test-payment functions → explicit test-payment service

Keep the existing `server/src/services/booking-domain.js` as the source of shared pricing, cancellation, invoice, and normalization rules unless tests prove a safe relocation.

## Later targets

After booking/payment is stable, consider:

- `auth-service.js`: registration, login, OTP, sessions, passwords, and profile flows, preserving shared normalization and crypto behavior.
- The two repositories: split by domain behind matching contracts, while retaining the current adapter selection in `repositories/index.js`.
- `content-service.js`: public projection/read behavior versus admin editing/workflow behavior.
- Large React files: extract presentational and stateful sections only after component tests cover the existing behavior.

## Forbidden changes in this task

- No microservice extraction.
- No API redesign.
- No payment live-mode support.
- No new DynamoDB table or key scheme.
- No removal of memory-repository support.
- No secret movement into `VITE_*` variables.
- No broad dependency upgrades.
- No deletion of tests because they are inconvenient.

## Final response format

Return:

1. Current architecture and verified invariants.
2. Recommended phase and why it is first.
3. Exact files to add/change/leave untouched.
4. Dependency flow before and after.
5. Tests/commands run and their results.
6. Risks, blockers, and rollback point.
7. Deferred feature recommendations, clearly separated from refactoring work.
8. The next smallest safe implementation step.
