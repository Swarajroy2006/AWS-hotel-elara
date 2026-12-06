# API endpoints

Base path: `/api`. Successful responses use `{ "success": true, ... }`; errors use `{ "success": false, "error": { "code", "message", "fields?" } }`. Validation errors are HTTP 400, unauthenticated calls are 401, missing admin role is 403, unavailable/conflicting reservations are 409, absent resources are 404, and unconfigured cloud services are 503. Internal exceptions and stack traces are not returned.

The machine-readable OpenAPI 3.1 contract is [openapi.json](openapi.json). Validate it with `npx --yes @redocly/cli lint docs/api/openapi.json`. The contract covers production routes; the conditional OTP delivery test routes below remain environment-gated.

Authentication uses an opaque `elara_session` cookie backed by DynamoDB. It is `HttpOnly`, `SameSite=Strict`, scoped to `/api`, and `Secure` in production. The separate `elara_csrf` cookie is readable by the browser and scoped to `/`; for authenticated state-changing requests, send its value in `X-CSRF-Token`. All state-changing requests require an allowed `Origin`, including public login, registration, and logout requests. Roles are loaded from the server-side account record, never trusted from the browser.

## Shared contract

Example booking request:

```json
{
  "roomId": "garden-suite",
  "checkIn": "2027-06-10",
  "checkOut": "2027-06-13",
  "guests": 2
}
```

Example booking response (`201 Created`):

```json
{
  "success": true,
  "booking": {
    "bookingId": "booking-123",
    "roomId": "garden-suite",
    "checkIn": "2027-06-10",
    "checkOut": "2027-06-13",
    "nights": ["2027-06-10", "2027-06-11", "2027-06-12"],
    "guestCount": 2,
    "pricePerNight": 240,
    "totalPrice": 720,
    "currency": "INR",
    "paymentAmount": 72000,
    "paymentStatus": "CREATED",
    "status": "PENDING_PAYMENT"
  },
  "checkout": {
    "keyId": "rzp_test_public_key_id",
    "orderId": "order_test_123",
    "amount": 72000,
    "currency": "INR"
  }
}
```

Every error response has this shape; `fields` is present for Zod validation failures and contains dotted field paths:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "One or more fields are invalid.",
    "fields": [
      { "path": "checkIn", "message": "Check-in must be a future date." }
    ]
  }
}
```

| HTTP status | Meaning                                                                              | Example codes                                                          |
| ----------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `400`       | Invalid body, query, date, or state value                                            | `VALIDATION_FAILED`, `INVALID_DATES`, `CHECK_IN_NOT_FUTURE`            |
| `401`       | Missing, invalid, expired, or revoked session                                        | `AUTH_REQUIRED`, `INVALID_SESSION`                                     |
| `403`       | Admin role, CSRF token, or Origin check failed                                       | `ADMIN_REQUIRED`, `CSRF_INVALID`, `CSRF_ORIGIN_DENIED`                 |
| `404`       | Route or resource absent; another guest's booking is intentionally indistinguishable | `ROUTE_NOT_FOUND`, `ROOM_NOT_FOUND`, `BOOKING_NOT_FOUND`               |
| `409`       | Reservation conflict or invalid state transition                                     | `ROOM_UNAVAILABLE`, `INVALID_BOOKING_TRANSITION`, `STAY_NOT_COMPLETED` |
| `413`       | Upload exceeds configured size limit                                                 | `PHOTO_TOO_LARGE`, `IMAGE_TOO_LARGE`                                   |
| `429`       | Rate limit exceeded                                                                  | `RATE_LIMITED`                                                         |
| `500`       | Unexpected server failure; details are logged server-side only                       | `INTERNAL_ERROR`                                                       |
| `503`       | Required cloud/provider service is unavailable                                       | Provider-specific `*_UNAVAILABLE` or delivery code                     |

Validation constraints are enforced server-side:

- JSON request bodies are limited to 1 MiB. Schemas marked strict reject unknown fields.
- Email values are trimmed, validated, limited to 254 characters, and normalized to lowercase. Names are trimmed and limited to 1-80 characters.
- Passwords are at most 128 characters and must contain at least three of lowercase, uppercase, number, or symbol.
- OTP values are exactly six digits. OTP expiry, resend cooldowns, and attempt limits are server controlled.
- Dates are real UTC calendar dates in `YYYY-MM-DD`; check-in must be after today, check-out must follow check-in, and a stay may not exceed 98 nights.
- Booking `guests` is an integer from 1 to 12 and must also fit the selected room's capacity. Booking prices are always server-calculated.
- Room fields have the limits in the OpenAPI schemas; notable limits include occupancy 1-12, up to 30 amenities and 40 features, and a positive nightly price no greater than 100,000.
- Profile photos accept JPEG, PNG, WebP, or AVIF up to 5 MiB. Room-image uploads accept those formats and use the configured S3 upload size limit.

## Booking states

```mermaid
stateDiagram-v2
		[*] --> PENDING_PAYMENT: Test Mode order created and room-nights held
		PENDING_PAYMENT --> CONFIRMED: server verifies captured payment before hold expiry
		PENDING_PAYMENT --> EXPIRED: hold expires
		PENDING_PAYMENT --> CANCELLED: guest/admin cancels
		CONFIRMED --> CANCELLED: guest/admin before check-in
		CONFIRMED --> COMPLETED: admin on/after check-out
		CANCELLED --> [*]
		EXPIRED --> [*]
		COMPLETED --> [*]
```

Payment state is stored separately as `CREATED`, `FAILED`, `CAPTURED`, or `EXPIRED`. Cancelled and completed bookings are terminal; repeating a cancellation returns the existing cancelled booking. Only a server-verified captured Test Mode payment can confirm a booking.

## Pagination and filtering

There is no public page/cursor pagination today. `GET /rooms` returns all matching active rooms. Filters combine with AND semantics; repeated `amenities` values require every amenity to match. `checkIn` and `checkOut` must be supplied together, and matching occupied room-nights are excluded. Supported sort values are `featured`, `price-asc`, `price-desc`, and `size-desc`.

`GET /bookings` returns the signed-in guest's bookings newest first, capped at 100; it accepts no filter or pagination parameters. `GET /admin/bookings` supports server-side cursor pagination (`limit` up to 100, opaque `cursor`), sorting (`createdAt`, `checkIn`, `checkOut`, `guestName`, `roomName`, `totalPrice`, `status`), and filtering (`status`, `paymentStatus`, `roomId`, `userId`, `checkInFrom`/`checkInTo` or `from`/`to`, `checkOutFrom`/`checkOutTo`, `createdFrom`/`createdTo`, and `search`). Invalid filters or cursors return `400`.

## Health and authentication

| Method / URL                                                              | Access                           | Request                                                                            | Result                                                                                                                                                                                      |
| ------------------------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                                             | Public                           | —                                                                                  | API liveness and configured data-store mode; does not assert cloud connectivity                                                                                                             |
| `POST /auth/register`                                                     | Public, rate-limited             | `{ firstName, lastName, email, phoneNumber, password }`                            | Creates a GUEST account and sends an email OTP; sends an SMS OTP only when `AUTH_REQUIRE_MOBILE_VERIFICATION=true`                                                                          |
| `POST /auth/register`                                                     | Public, rate-limited             | `{ firstName, lastName, email?, phoneNumber?, primaryChannel?, password }`         | Requires at least one contact; the primary contact is verified before activation. If both contacts are provided, `primaryChannel` selects `email` or `sms` (defaults to email when present) |
| `POST /auth/verify-registration`                                          | Public, rate-limited             | `{ channel: "email" \| "sms", contact, code }`                                     | Verifies the selected registration contact and activates eligible accounts                                                                                                                  |
| `POST /auth/resend-registration-otp`                                      | Public, rate-limited             | `{ channel: "email" \| "sms", contact }`                                           | Resends a registration code with generic public messaging                                                                                                                                   |
| `POST /auth/verify-email` (`/auth/confirm` alias)                         | Public, rate-limited             | `{ email, code }`                                                                  | Verifies and consumes the email OTP                                                                                                                                                         |
| `POST /auth/verify-phone` (`/auth/verify-mobile` alias)                   | Public, rate-limited             | `{ email, code }`                                                                  | Verifies and consumes the mobile OTP                                                                                                                                                        |
| `POST /auth/resend-email-otp`                                             | Public, rate-limited             | `{ email }`                                                                        | Resends an email verification challenge with a generic response                                                                                                                             |
| `POST /auth/resend-mobile-otp`                                            | Public, rate-limited             | `{ email }`                                                                        | Resends a mobile verification challenge with a generic response                                                                                                                             |
| `POST /auth/login`                                                        | Public, rate-limited             | `{ identifier, password }` or legacy `{ email, password }`                         | Accepts a registered email or mobile number, verifies Argon2id password and account status, then sets HTTP-only session and CSRF cookies                                                    |
| `POST /auth/admin-login`                                                  | Public, rate-limited             | `{ email, password }`                                                              | Same foundation; only a DynamoDB account with role `ADMIN` can sign in                                                                                                                      |
| `POST /auth/login/send-otp`                                               | Public, rate-limited             | `{ channel: "email" \| "sms", contact }`                                           | Sends a short-lived sign-in code only to an active account's verified contact; response does not reveal account existence                                                                   |
| `POST /auth/login/verify-otp`                                             | Public, rate-limited             | `{ channel: "email" \| "sms", contact, code }`                                     | Consumes the single-use login OTP and sets the standard session and CSRF cookies                                                                                                            |
| `POST /auth/refresh`                                                      | Authenticated session + CSRF     | —                                                                                  | Rotates the opaque session and revokes the prior session                                                                                                                                    |
| `POST /auth/logout`                                                       | Public, allowed Origin           | —                                                                                  | Revokes the presented session and clears cookies                                                                                                                                            |
| `POST /auth/forgot-password`                                              | Public, rate-limited             | Legacy `{ email }` or `{ channel: "email" \| "sms", contact }`                     | Starts recovery without disclosing whether the account exists; SMS recovery requires a verified number                                                                                      |
| `POST /auth/reset-password`                                               | Public, rate-limited             | Legacy `{ email, code, newPassword }` or `{ channel, contact, code, newPassword }` | Consumes the purpose-bound recovery OTP, changes the password, and invalidates prior sessions                                                                                               |
| `POST /auth/change-password`                                              | Guest + CSRF                     | `{ currentPassword, newPassword }`                                                 | Changes password and invalidates prior sessions                                                                                                                                             |
| `POST /auth/bootstrap-admin`                                              | Public, one-time bootstrap token | `{ email, token }`                                                                 | Promotes one verified active account to the initial ADMIN                                                                                                                                   |
| `GET /auth/me`                                                            | Optional session                 | —                                                                                  | `{ authenticated, profile, isAdmin }`                                                                                                                                                       |
| `PATCH /auth/me`                                                          | Guest + CSRF                     | `{ firstName?, lastName? }`                                                        | Updates profile fields only; role and contacts cannot be changed here                                                                                                                       |
| `POST /auth/me/profile-photo`                                             | Guest/admin + CSRF, rate-limited | Multipart field `photo`                                                            | Validates a JPEG/PNG/WebP/AVIF up to 5 MB, stores it as an authenticated Cloudinary asset, and replaces the prior photo safely                                                              |
| `DELETE /auth/me/profile-photo`                                           | Guest/admin + CSRF, rate-limited | —                                                                                  | Removes the current user's photo reference and corresponding authenticated Cloudinary asset                                                                                                 |
| `POST /auth/me/change-email` / `POST /auth/me/change-phone`               | Guest + CSRF                     | New `email` or `phoneNumber`, plus `currentPassword`                               | Reauthenticates with the current password and sends a verification challenge to the new contact; also supports adding a missing contact                                                     |
| `POST /auth/me/verify-email-change` / `POST /auth/me/verify-phone-change` | Guest + CSRF                     | `{ code }`                                                                         | Verifies the new contact and atomically swaps its unique-contact lock                                                                                                                       |

## SMS delivery test

Both OTP test pages are enabled by default; set `INDIAHOST_OTP_TEST_PAGE_ENABLED=false` to disable them. `DATA_STORE=dynamodb` is required. In development, requests must originate from loopback. In production, the pages and endpoints require an authenticated administrator session. For SMS, use only numbers you control or have permission to test.

| Method / URL            | Access                                            | Request                              | Result                                                                                                                         |
| ----------------------- | ------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `POST /test-otp/send`   | Development loopback, or production administrator | `{ phoneNumber }` (10 Indian digits) | Sends a six-digit SMS OTP; resends after one minute, reusing the code for the first three minutes before issuing a replacement |
| `POST /test-otp/verify` | Development loopback, or production administrator | `{ phoneNumber, code }`              | Verifies and consumes the OTP; maximum five attempts                                                                           |

## Email delivery test

`INDIAHOST_OTP_TEST_PAGE_ENABLED` also controls the email test page. `DATA_STORE=dynamodb` is required. In development, requests must originate from loopback. In production, the page and endpoints require an authenticated administrator session. Use only email addresses you control or have permission to test. Provider acceptance does not guarantee inbox placement; check the inbox and spam folder.

| Method / URL                  | Access                                            | Request           | Result                                                                                                                           |
| ----------------------------- | ------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `POST /test-email-otp/send`   | Development loopback, or production administrator | `{ email }`       | Sends a six-digit email OTP; resends after one minute, reusing the code for the first three minutes before issuing a replacement |
| `POST /test-email-otp/verify` | Development loopback, or production administrator | `{ email, code }` | Verifies and consumes the OTP; maximum five attempts                                                                             |

## Public rooms

| Method / URL                                      | Access              | Request                                                                                                               | Result                                                                                       |
| ------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /rooms`                                      | Public              | Optional `category`, `guests`, `maxPrice`, `bedType`, repeated `amenities`, `sortBy`, and paired `checkIn`/`checkOut` | Active rooms; if dates are present, rooms with an occupied room-night are excluded           |
| `GET /rooms/:roomId`                              | Public              | Path room ID                                                                                                          | Active room and accessible image URLs                                                        |
| `POST /rooms/quote`                               | Public              | `{ checkIn, checkOut, roomId \| rooms[], adults?, children?, guests?, promoCode? }`                                   | Server-calculated pricing breakdown (subtotal, promo discount, GST, service fee, total), cancellation policy, and availability |
| `GET /assets/public/:category/:version/:filename` | Public content only | Safe category, version, and filename path segments                                                                    | Redirects to a fresh short-lived S3 GET URL for an object under the configured public prefix |

Dates must be valid UTC `YYYY-MM-DD`; check-in must be in the future, checkout later than check-in, and stay length is at most 98 nights.

## Public editorial content

Public editorial endpoints return only `PUBLISHED` items, strip admin/audit metadata, emit `Cache-Control: public, max-age=60, stale-while-revalidate=300`, `ETag`, and `Last-Modified`, and respond with `304 Not Modified` when `If-None-Match` matches.

| Method / URL | Access | Result |
|---|---|---|
| `GET /content/facilities` | Public | Published facilities sorted by `sortOrder` |
| `GET /content/facilities/:slug` | Public | Single published facility by slug |
| `GET /content/dining` | Public | Published dining overview with published menu items and categories |
| `GET /content/dining/:slug` | Public | Specific published dining venue and its published menu items |
| `GET /content/gallery` | Public | Published gallery items sorted by `sortOrder` |
| `GET /content/testimonials` | Public | Published guest testimonials sorted by `sortOrder` |
| `GET /content/settings/public` | Public | Published site/editorial settings (tagline, hero subcopy, contact, address, hours, socials, hero/about copy & imagery) |

## Guest bookings

All booking endpoints require a guest session. Booking requests accept either legacy `{ roomId, checkIn, checkOut, guests }` or multi-room `{ checkIn, checkOut, rooms: [{ roomId, adults?, children?, guests? }], adults?, children?, promoCode? }`. Client-supplied prices, taxes, discounts, and totals are ignored/rejected.

| Method / URL | Access | Result |
|---|---|---|
| `POST /bookings/quote` | Guest | Server-side quote preview for single or multi-room stays with promo, GST, service fee, and cancellation policy |
| `POST /bookings` | Guest + CSRF | Requires stored room prices in INR, calculates subtotal/promo/GST/service fee server-side, snapshots cancellation policy, and atomically creates a `PENDING_PAYMENT` booking with temporary room-night holds |
| `GET /bookings` | Guest | Authenticated guest's booking history only (normalized for legacy & multi-room records) |
| `GET /bookings/:bookingId` | Owning guest | Booking detail including pricing, timeline, invoice ID, and email statuses; other guests receive 404 |
| `PATCH /bookings/:bookingId` | Owning guest + CSRF | Atomically modifies dates, rooms, guests, or promo code on `PENDING_PAYMENT` or future `CONFIRMED` bookings |
| `POST /bookings/:bookingId/simulate-payment` | Owning guest + CSRF | Accepts `{ "outcome": "success" \| "failure" }`. Success atomically confirms the booking, activates held nights, generates `invoiceId`, and triggers confirmation email |
| `POST /bookings/:bookingId/verify-payment` | Owning guest + CSRF | Requires `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature`; verifies the HMAC, fetches payment state from Razorpay, checks order/amount/currency/captured status, then atomically confirms the booking and activates held nights |
| `POST /bookings/:bookingId/retry-payment` | Owning guest + CSRF | Starts a new demo attempt or Razorpay Test Mode order after a failed attempt while the original room hold remains active |
| `GET /bookings/:bookingId/invoice` | Owning guest | Returns structured itemized invoice with simulated-payment disclaimer |
| `POST /bookings/:bookingId/resend-confirmation` | Owning guest + CSRF | Resends booking confirmation email and appends to timeline |
| `POST /bookings/:bookingId/send-reminder` | Owning guest + CSRF | Sends pre-arrival stay reminder email for confirmed bookings |
| `POST /bookings/:bookingId/cancel` | Owning guest + CSRF | Evaluates cancellation policy (48h free window vs 1-night fee), releases room-night reservations atomically, and sends cancellation email |

`POST /webhooks/razorpay` is mounted at the API root as `/api/webhooks/razorpay`. It accepts a raw JSON body, requires `X-Razorpay-Signature` and `x-razorpay-event-id`, verifies the signature with `RAZORPAY_WEBHOOK_SECRET`, fetches payment state from Razorpay, and deduplicates events. Configure `payment.captured` and `payment.failed` in the Razorpay Test Mode dashboard. It does not use guest cookies or CSRF; the HMAC is its authentication. Razorpay may retry non-2xx responses.

Payments are test-only. Set `PAYMENT_MODE=test`, `RAZORPAY_KEY_ID` to a key beginning with `rzp_test_`, `RAZORPAY_KEY_SECRET`, and `PAYMENT_HOLD_MINUTES` (default 15). `RAZORPAY_WEBHOOK_SECRET` is optional and is needed only if you configure webhooks; without it, webhook requests are rejected while Checkout signature and captured-payment verification continue to work. Do not provide live keys. Missing API credentials return an explicit configuration error and never bypass payment. All Razorpay secrets remain server-side. Room inventory must have explicitly stored INR prices; no USD conversion is performed for missing or non-INR room currency.

## Admin

All admin endpoints require an unexpired, non-revoked session and the account's server-loaded DynamoDB role to be `ADMIN`.

| Method / URL                              | Request                                   | Result                                                                                                                      |
| ----------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /admin/dashboard`                    | —                                         | Live room counts, booking counts/statuses, today's occupancy, recent bookings, payment capability flag                      |
| `PATCH /admin/users/:userId/role`         | `{ role: "GUEST" \| "ADMIN" }`            | Changes another account's role; only verified active accounts can be promoted and role changes invalidate existing sessions |
| `GET /admin/rooms`                        | —                                         | All active and archived rooms                                                                                               |
| `POST /admin/rooms`                       | Validated room fields                     | Creates active room                                                                                                         |
| `GET /admin/rooms/:roomId`                | —                                         | Room details including image metadata                                                                                       |
| `PUT /admin/rooms/:roomId`                | Complete validated room fields            | Updates active room                                                                                                         |
| `DELETE /admin/rooms/:roomId`             | —                                         | Archives the room; booking/reservation history is retained                                                                  |
| `PATCH /admin/rooms/:roomId/status`       | `{ status: "ACTIVE" \| "ARCHIVED" }`      | Archives or restores a room without deleting its record                                                                     |
| `POST /admin/rooms/:roomId/images`        | Multipart `image`                         | Validates and uploads JPEG/PNG/WebP/AVIF to S3, stores its key and metadata                                                 |
| `DELETE /admin/rooms/:roomId/images`      | `{ key }`                                 | Removes an image attached to the named room                                                                                 |
| `GET /admin/bookings`                     | Paginated filters, sort, cursor           | Search/filter/sort/paginate booking snapshots via GSI2/GSI1                                                                 |
| `GET /admin/bookings/:bookingId`          | —                                         | Complete admin-safe booking detail, pricing, payment/refund state, and audit timeline                                       |
| `POST /admin/bookings/:bookingId/check-in`| Optional override & reason                | Idempotently transitions `CONFIRMED -> CHECKED_IN` (with audit log)                                                         |
| `POST /admin/bookings/:bookingId/check-out`| Optional override & reason               | Idempotently transitions `CHECKED_IN -> CHECKED_OUT` (with audit log)                                                       |
| `POST /admin/bookings/:bookingId/cancel`  | Optional `reason`, `allowCheckedInCancel` | Idempotently cancels booking, releases eligible room-nights, and records audit log                                          |
| `POST /admin/bookings/:bookingId/refund`  | `{ amount?, reason, idempotencyKey }`     | Idempotent full or partial refund in integer paise with concurrency lock                                                    |
| `PATCH /admin/bookings/:bookingId/status` | `{ status: "CANCELLED" \| "COMPLETED" }` | Legacy status transition endpoint (audited)                                                                                 |
| `GET /admin/availability`                 | `from`, `to`, `roomId`, `status`          | UTC room-by-day availability calendar (max 60 nights, checkout exclusive)                                                   |
| `GET /admin/reports/revenue`              | `from`, `to`, `roomId`, `groupBy`         | Server-side gross/captured/refunded/net revenue report in paise & INR (max 366 days)                                        |
| `GET /admin/guests`                       | `search`, `role`, `accountStatus`, `cursor`| Paginated guest directory with booking counts & captured spend (secrets redacted)                                           |
| `GET /admin/guests/:userId`               | —                                         | Redacted guest profile, booking history, and audit timeline                                                                 |
| `PATCH /admin/guests/:userId/status`      | `{ accountStatus, reason? }`              | Updates guest status (`ACTIVE`, `SUSPENDED`, `DISABLED`) with self-protection & audit log                                   |
| `GET /admin/audit-logs`                   | `entityType`, `entityId`, `actorUserId`, `from`, `to`, `cursor` | Paginated persistent administrator audit history                                                  |
| `GET /admin/bookings`                     | Optional `status`, `from`, `to`, `search` | Search/filter booking and guest snapshots                                                                                   |
| `PATCH /admin/bookings/:bookingId/status` | `{ status: "CANCELLED" \| "COMPLETED" }` | Cancels eligible future bookings or marks a checked-out booking completed                                                   |
| `POST /admin/test-payments/order`         | `{ amount }` in whole INR rupees          | Creates a Razorpay Test Mode order tagged for admin testing; does not create a hotel booking                                |
| `POST /admin/test-payments/verify`        | Razorpay order, payment, and signature IDs | Verifies the tagged order and captured payment with Razorpay before returning a success result                               |
| `GET /admin/operations/health`            | Optional `refresh=true\|false`             | Operational health snapshot: uptime, request/latency/error summary, DynamoDB timing, cached provider status, alert config   |
| `GET /admin/operations/errors`            | `windowMinutes`, `errorCode`, `route`, `severity`, `limit`, `offset` | Bounded grouped error summary with recent safe `requestId` samples (no PII or stack traces) |
| `GET /admin/operations/failed-payments`   | `from`, `to`, `paymentStatus`, `failureCode`, `bookingStatus`, `limit`, `offset` | Safe failed-payment monitor (explicitly labels `SIMULATED` vs `RAZORPAY_TEST`; audited) |
| `GET /admin/content`                      | `type?`, `status?`, `limit?`, `cursor?`   | Paginated editorial content list across all lifecycle states (`DRAFT`, `PUBLISHED`, `ARCHIVED`)                           |
| `POST /admin/content/:type`               | Validated editorial payload               | Creates a new editorial item (defaults to `DRAFT`) with unique slug lock and audit event                                   |
| `GET /admin/content/:type/:id`            | —                                         | Single editorial item with admin metadata, version, and resolved asset URLs                                               |
| `PUT /admin/content/:type/:id`            | Partial/full validated fields + `expectedVersion?` | Updates editorial item with optimistic concurrency (`409` on stale version) and cache invalidation              |
| `PATCH /admin/content/:type/:id/publish`  | `{ expectedVersion?, expectedUpdatedAt? }` | Validates required fields/assets (`422` if incomplete), sets `PUBLISHED`, invalidates public cache                         |
| `PATCH /admin/content/:type/:id/unpublish`| `{ expectedVersion?, expectedUpdatedAt? }` | Transitions `PUBLISHED -> DRAFT`, invalidates public cache                                                                 |
| `PATCH /admin/content/:type/:id/archive`  | `{ expectedVersion?, expectedUpdatedAt? }` | Soft-archives item (`ARCHIVED`), removes from public endpoints, invalidates public cache                                  |
| `PATCH /admin/content/:type/:id/restore`  | `{ expectedVersion?, expectedUpdatedAt? }` | Restores `ARCHIVED -> DRAFT`                                                                                              |
| `PATCH /admin/content/:type/reorder`      | `{ items: [{ id, sortOrder, expectedVersion? }] }` | Bulk updates display order (rejects duplicate IDs/sortOrders)                                                     |
| `DELETE /admin/content/:type/:id`         | —                                         | Soft-archives item (`ARCHIVED`)                                                                                           |
| `POST /admin/content/:type/:id/assets`    | Multipart `image` + `altText?` + `field?` | Validates MIME/magic-bytes/size, uploads to S3 `public/content/...`, attaches metadata                                   |
| `DELETE /admin/content/:type/:id/assets/:assetId` | —                                 | Detaches and deletes asset (`409 ASSET_IN_USE` if referenced by published content)                                        |

The admin payment endpoints require CSRF verification and are limited to 20 requests per IP every 15 minutes. The test-payment panel uses Razorpay Standard Checkout in Test Mode; it does not create a hotel booking. Administrators may cancel pending-payment bookings but cannot confirm them or mark them paid. Only server-verified captured Test Mode payments can confirm a booking. Admin transitions and booking rules are described in [the database schema](../database/schema.md).

## Rate limits and validation

Authentication requests are limited to 10 attempts per IP per 15 minutes; OTP endpoints have an additional IP limit, per-account resend cooldown, expiry, and attempt cap. Guest booking creation is limited to 20 per IP per hour. Room image uploads are limited to 30 per IP per hour and capped by configured file size. Public asset redirects only sign objects under the allowlisted public prefix; no private asset endpoint exists until an ownership model is introduced. All request bodies and query filters are validated server-side; status changes are allowlisted.
