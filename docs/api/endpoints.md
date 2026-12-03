# API endpoints

Base path: `/api`. Successful responses use `{ "success": true, ... }`; errors use `{ "success": false, "error": { "code", "message", "fields?" } }`. Validation errors are HTTP 400, unauthenticated calls are 401, missing admin role is 403, unavailable/conflicting reservations are 409, absent resources are 404, and unconfigured cloud services are 503. Internal exceptions and stack traces are not returned.

Authentication uses HTTP-only same-site cookies. “Guest” means a verified Cognito access token. “Admin” means that token also contains the configured Cognito group. The browser never supplies trusted role claims.

## Health and authentication

| Method / URL | Access | Request | Result |
|---|---|---|---|
| `GET /health` | Public | — | API liveness and configured data-store mode; does not assert cloud connectivity |
| `POST /auth/register` | Public, rate-limited | `{ firstName, lastName, email, password }` | Cognito guest signup; verification required |
| `POST /auth/confirm` | Public, rate-limited | `{ email, code }` | Confirms guest signup |
| `POST /auth/login` | Public, rate-limited | `{ email, password }` | Starts Cognito password flow and sets HTTP-only session cookies |
| `POST /auth/admin-login` | Public, rate-limited | `{ email, password }` | Starts the same Cognito flow; sets cookies only after verifying membership in the configured admin group |
| `POST /auth/refresh` | Refresh cookie, rate-limited | — | Rotates the access cookie using the refresh cookie |
| `POST /auth/logout` | Public | — | Revokes refresh token where configured and clears cookies |
| `POST /auth/forgot-password` | Public, rate-limited | `{ email }` | Begins Cognito recovery; message does not reveal whether account exists |
| `POST /auth/reset-password` | Public, rate-limited | `{ email, code, newPassword }` | Completes password reset |
| `GET /auth/me` | Optional session | — | `{ authenticated, profile, groups, isAdmin }` |
| `PATCH /auth/me` | Guest | `{ firstName?, lastName?, phoneNumber? }` | Updates permitted Cognito profile attributes; email/role cannot be changed here |

## Public rooms

| Method / URL | Access | Request | Result |
|---|---|---|---|
| `GET /rooms` | Public | Optional `category`, `guests`, `maxPrice`, `bedType`, repeated `amenities`, `sortBy`, and paired `checkIn`/`checkOut` | Active rooms; if dates are present, rooms with an occupied room-night are excluded |
| `GET /rooms/:roomId` | Public | Path room ID | Active room and accessible image URLs |
| `GET /rooms/:roomId/availability` | Public | Required `checkIn`, `checkOut`; optional `guests` | `{ available, checkIn, checkOut, nights }` or capacity-unavailable reason |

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

All admin endpoints require a verified access token in the configured Cognito group.

| Method / URL | Request | Result |
|---|---|---|
| `GET /admin/dashboard` | — | Live room counts, booking counts/statuses, today's occupancy, recent bookings, payment capability flag |
| `GET /admin/rooms` | — | All active and archived rooms |
| `POST /admin/rooms` | Validated room fields | Creates active room |
| `GET /admin/rooms/:roomId` | — | Room details including image metadata |
| `PUT /admin/rooms/:roomId` | Complete validated room fields | Updates active room |
| `DELETE /admin/rooms/:roomId` | — | Archives the room; booking/reservation history is retained |
| `PATCH /admin/rooms/:roomId/status` | `{ status: "ACTIVE" \| "ARCHIVED" }` | Archives or restores a room without deleting its record |
| `POST /admin/rooms/:roomId/images` | Multipart `image` | Validates and uploads JPEG/PNG/WebP to S3, stores its key and metadata |
| `DELETE /admin/rooms/:roomId/images` | `{ key }` | Removes an image attached to the named room |
| `GET /admin/bookings` | Optional `status`, `from`, `to`, `search` | Search/filter booking and guest snapshots |
| `PATCH /admin/bookings/:bookingId/status` | `{ status: "CANCELLED" \| "COMPLETED" }` | Cancels eligible future bookings or marks a checked-out booking completed |

No payment endpoint or payment integration exists. Admin transitions and booking rules are described in [the database schema](../database/schema.md).

## Rate limits and validation

Authentication requests are limited to 10 attempts per IP per 15 minutes. Guest booking creation is limited to 20 per IP per hour. Room image uploads are limited to 30 per IP per hour and capped by configured file size. All request bodies and query filters are validated server-side; status changes are allowlisted.
