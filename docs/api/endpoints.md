# API endpoints

Base path: `/api`. Successful responses use `{ "success": true, ... }`; errors use `{ "success": false, "error": { "code", "message", "fields?" } }`. Validation errors are HTTP 400, unauthenticated calls are 401, missing admin role is 403, unavailable/conflicting reservations are 409, absent resources are 404, and unconfigured cloud services are 503. Internal exceptions and stack traces are not returned.

Authentication uses opaque, HTTP-only same-site session cookies backed by DynamoDB. Authenticated state-changing requests require the session-bound `elara_csrf` cookie value in the `X-CSRF-Token` header and an allowed `Origin`. The browser never supplies trusted role claims.

## Health and authentication

| Method / URL | Access | Request | Result |
|---|---|---|---|
| `GET /health` | Public | — | API liveness and configured data-store mode; does not assert cloud connectivity |
| `POST /auth/register` | Public, rate-limited | `{ firstName, lastName, email, phoneNumber, password }` | Creates a GUEST account and sends an email OTP; sends an SMS OTP only when `AUTH_REQUIRE_MOBILE_VERIFICATION=true` |
| `POST /auth/register` | Public, rate-limited | `{ firstName, lastName, email?, phoneNumber?, primaryChannel?, password }` | Requires at least one contact; the primary contact is verified before activation. If both contacts are provided, `primaryChannel` selects `email` or `sms` (defaults to email when present) |
| `POST /auth/verify-registration` | Public, rate-limited | `{ channel: "email" \| "sms", contact, code }` | Verifies the selected registration contact and activates eligible accounts |
| `POST /auth/resend-registration-otp` | Public, rate-limited | `{ channel: "email" \| "sms", contact }` | Resends a registration code with generic public messaging |
| `POST /auth/verify-email` (`/auth/confirm` alias) | Public, rate-limited | `{ email, code }` | Verifies and consumes the email OTP |
| `POST /auth/verify-phone` (`/auth/verify-mobile` alias) | Public, rate-limited | `{ email, code }` | Verifies and consumes the mobile OTP |
| `POST /auth/resend-email-otp` | Public, rate-limited | `{ email }` | Resends an email verification challenge with a generic response |
| `POST /auth/resend-mobile-otp` | Public, rate-limited | `{ email }` | Resends a mobile verification challenge with a generic response |
| `POST /auth/login` | Public, rate-limited | `{ identifier, password }` or legacy `{ email, password }` | Accepts a registered email or mobile number, verifies Argon2id password and account status, then sets HTTP-only session and CSRF cookies |
| `POST /auth/admin-login` | Public, rate-limited | `{ email, password }` | Same foundation; only a DynamoDB account with role `ADMIN` can sign in |
| `POST /auth/login/send-otp` | Public, rate-limited | `{ channel: "email" \| "sms", contact }` | Sends a short-lived sign-in code only to an active account's verified contact; response does not reveal account existence |
| `POST /auth/login/verify-otp` | Public, rate-limited | `{ channel: "email" \| "sms", contact, code }` | Consumes the single-use login OTP and sets the standard session and CSRF cookies |
| `POST /auth/refresh` | Authenticated session + CSRF | — | Rotates the opaque session and revokes the prior session |
| `POST /auth/logout` | Public, allowed Origin | — | Revokes the presented session and clears cookies |
| `POST /auth/forgot-password` | Public, rate-limited | Legacy `{ email }` or `{ channel: "email" \| "sms", contact }` | Starts recovery without disclosing whether the account exists; SMS recovery requires a verified number |
| `POST /auth/reset-password` | Public, rate-limited | Legacy `{ email, code, newPassword }` or `{ channel, contact, code, newPassword }` | Consumes the purpose-bound recovery OTP, changes the password, and invalidates prior sessions |
| `POST /auth/change-password` | Guest + CSRF | `{ currentPassword, newPassword }` | Changes password and invalidates prior sessions |
| `POST /auth/bootstrap-admin` | Public, one-time bootstrap token | `{ email, token }` | Promotes one verified active account to the initial ADMIN |
| `GET /auth/me` | Optional session | — | `{ authenticated, profile, isAdmin }` |
| `PATCH /auth/me` | Guest + CSRF | `{ firstName?, lastName? }` | Updates profile fields only; role and contacts cannot be changed here |
| `POST /auth/me/profile-photo` | Guest/admin + CSRF, rate-limited | Multipart field `photo` | Validates a JPEG/PNG/WebP/AVIF up to 5 MB, stores it as an authenticated Cloudinary asset, and replaces the prior photo safely |
| `DELETE /auth/me/profile-photo` | Guest/admin + CSRF, rate-limited | — | Removes the current user's photo reference and corresponding authenticated Cloudinary asset |
| `POST /auth/me/change-email` / `POST /auth/me/change-phone` | Guest + CSRF | New `email` or `phoneNumber`, plus `currentPassword` | Reauthenticates with the current password and sends a verification challenge to the new contact; also supports adding a missing contact |
| `POST /auth/me/verify-email-change` / `POST /auth/me/verify-phone-change` | Guest + CSRF | `{ code }` | Verifies the new contact and atomically swaps its unique-contact lock |

## SMS delivery test

Both OTP test pages are enabled by default; set `INDIAHOST_OTP_TEST_PAGE_ENABLED=false` to disable them. `DATA_STORE=dynamodb` is required. In development, requests must originate from loopback. In production, the pages and endpoints require an authenticated administrator session. For SMS, use only numbers you control or have permission to test.

| Method / URL | Access | Request | Result |
|---|---|---|---|
| `POST /test-otp/send` | Development loopback, or production administrator | `{ phoneNumber }` (10 Indian digits) | Sends a six-digit SMS OTP; resends after one minute, reusing the code for the first three minutes before issuing a replacement |
| `POST /test-otp/verify` | Development loopback, or production administrator | `{ phoneNumber, code }` | Verifies and consumes the OTP; maximum five attempts |

## Email delivery test

`INDIAHOST_OTP_TEST_PAGE_ENABLED` also controls the email test page. `DATA_STORE=dynamodb` is required. In development, requests must originate from loopback. In production, the page and endpoints require an authenticated administrator session. Use only email addresses you control or have permission to test. Provider acceptance does not guarantee inbox placement; check the inbox and spam folder.

| Method / URL | Access | Request | Result |
|---|---|---|---|
| `POST /test-email-otp/send` | Development loopback, or production administrator | `{ email }` | Sends a six-digit email OTP; resends after one minute, reusing the code for the first three minutes before issuing a replacement |
| `POST /test-email-otp/verify` | Development loopback, or production administrator | `{ email, code }` | Verifies and consumes the OTP; maximum five attempts |

## Public rooms

| Method / URL | Access | Request | Result |
|---|---|---|---|
| `GET /rooms` | Public | Optional `category`, `guests`, `maxPrice`, `bedType`, repeated `amenities`, `sortBy`, and paired `checkIn`/`checkOut` | Active rooms; if dates are present, rooms with an occupied room-night are excluded |
| `GET /rooms/:roomId` | Public | Path room ID | Active room and accessible image URLs |
| `GET /rooms/:roomId/availability` | Public | Required `checkIn`, `checkOut`; optional `guests` | `{ available, checkIn, checkOut, nights }` or capacity-unavailable reason |
| `GET /assets/public/:category/:version/:filename` | Public content only | Safe category, version, and filename path segments | Redirects to a fresh short-lived S3 GET URL for an object under the configured public prefix |

Dates must be valid UTC `YYYY-MM-DD`; check-in must be in the future, checkout later than check-in, and stay length is at most 98 nights.

## Guest bookings

All booking endpoints require a guest session. Booking request fields are `roomId`, `checkIn`, `checkOut`, and integer `guests`; client-supplied prices are ignored/rejected.

| Method / URL | Access | Result |
|---|---|---|
| `POST /bookings` | Guest | Rechecks dates, room capacity and room-night keys; transactionally confirms the booking and returns a server-priced snapshot |
| `GET /bookings` | Guest | Authenticated guest's booking history only |
| `GET /bookings/:bookingId` | Owning guest | Booking detail; other guests receive 404 |
| `POST /bookings/:bookingId/cancel` | Owning guest | Cancels an eligible future confirmed stay and releases room-night reservations idempotently |

## Admin

All admin endpoints require an unexpired, non-revoked session and the account's server-loaded DynamoDB role to be `ADMIN`.

| Method / URL | Request | Result |
|---|---|---|
| `GET /admin/dashboard` | — | Live room counts, booking counts/statuses, today's occupancy, recent bookings, payment capability flag |
| `PATCH /admin/users/:userId/role` | `{ role: "GUEST" \| "ADMIN" }` | Changes another account's role; only verified active accounts can be promoted and role changes invalidate existing sessions |
| `GET /admin/rooms` | — | All active and archived rooms |
| `POST /admin/rooms` | Validated room fields | Creates active room |
| `GET /admin/rooms/:roomId` | — | Room details including image metadata |
| `PUT /admin/rooms/:roomId` | Complete validated room fields | Updates active room |
| `DELETE /admin/rooms/:roomId` | — | Archives the room; booking/reservation history is retained |
| `PATCH /admin/rooms/:roomId/status` | `{ status: "ACTIVE" \| "ARCHIVED" }` | Archives or restores a room without deleting its record |
| `POST /admin/rooms/:roomId/images` | Multipart `image` | Validates and uploads JPEG/PNG/WebP/AVIF to S3, stores its key and metadata |
| `DELETE /admin/rooms/:roomId/images` | `{ key }` | Removes an image attached to the named room |
| `GET /admin/bookings` | Optional `status`, `from`, `to`, `search` | Search/filter booking and guest snapshots |
| `PATCH /admin/bookings/:bookingId/status` | `{ status: "CANCELLED" \| "COMPLETED" }` | Cancels eligible future bookings or marks a checked-out booking completed |

No payment endpoint or payment integration exists. Admin transitions and booking rules are described in [the database schema](../database/schema.md).

## Rate limits and validation

Authentication requests are limited to 10 attempts per IP per 15 minutes; OTP endpoints have an additional IP limit, per-account resend cooldown, expiry, and attempt cap. Guest booking creation is limited to 20 per IP per hour. Room image uploads are limited to 30 per IP per hour and capped by configured file size. Public asset redirects only sign objects under the allowlisted public prefix; no private asset endpoint exists until an ownership model is introduced. All request bodies and query filters are validated server-side; status changes are allowlisted.
