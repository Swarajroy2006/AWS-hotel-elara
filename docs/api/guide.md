# API Guide

## Base URL and conventions

All endpoints are mounted under `/api`. The machine-readable contract is [OpenAPI 3.1](./openapi.json), and the full route inventory is in [endpoints.md](./endpoints.md).

Success envelope:
```json
{ "success": true }
```

Error envelope:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "One or more fields are invalid."
  }
}
```

Validation uses Zod. Internal stack traces are not returned to clients. Typical status codes: 400 invalid input, 401 unauthenticated, 403 unauthorized/CSRF/origin, 404 missing resource, 409 booking conflict, 413 upload too large, 429 rate-limited, 500 unexpected failure, and 503 required provider unavailable.

## Route modules

| Route module | Base route | Description |
|---|---|---|
| `auth-routes.js` | `/auth` | Registration, OTP, login, sessions, profile, recovery, bootstrap admin |
| `room-routes.js` | `/rooms` | Room listing/detail, date availability and quote |
| `booking-routes.js` | `/bookings` | Guest booking lifecycle and history |
| `admin-routes.js` | `/admin` | Admin dashboard, inventory, bookings, guest/report/operations features |
| `admin-content-routes.js` | `/admin/content` | Admin editorial CMS workflow |
| `content-routes.js` | `/content` | Public published content |
| `asset-routes.js` | `/assets` | Allowlisted public asset delivery |
| `contact-routes.js` | `/contact` | Contact request validation |
| `razorpay-webhook-routes.js` | `/webhooks/razorpay` | Test Mode webhook reconciliation |
| `chatbot-routes.js` | `/chatbot` | Elaryn 2.0 endpoint, on separate feature branch only |

## Common endpoint groups

Consult [endpoints.md](./endpoints.md) for exact access rules and request/response details.

### Health
- `GET /health`: lightweight API process status.
- `GET /health/live`: liveness.
- `GET /health/ready`: dependency readiness including DynamoDB.

### Authentication
- `POST /auth/register`
- `POST /auth/verify-registration`
- `POST /auth/login`
- `POST /auth/admin-login`
- `POST /auth/login/send-otp`
- `POST /auth/login/verify-otp`
- `POST /auth/logout`
- `GET /auth/me`

### Rooms and bookings
- `GET /rooms`
- `GET /rooms/:roomId`
- `GET /rooms/:roomId/availability`
- `POST /rooms/quote`
- Booking create, list, detail, modify, cancel and checkout routes are documented in the endpoint inventory.

### Administration
Admin dashboard, rooms, bookings, guest management, content CMS, reports, audit logs and operations routes require a server-validated ADMIN role. State-changing operations also require CSRF and trusted Origin checks.

## Authentication and CSRF

Authentication uses opaque server-backed `elara_session` cookies. They are HTTP-only, SameSite Strict, scoped to `/api`, and Secure in production. The `elara_csrf` cookie is browser-readable; authenticated state-changing requests send its value in `X-CSRF-Token`. Unsafe requests require an allowed Origin. The backend loads role from the account record; do not trust client-provided role flags.

## Date and booking rules

- Dates are ISO `YYYY-MM-DD` values.
- Check-in must be a future date; checkout must be later and is exclusive.
- Room price and all fees are calculated by the server.
- A room-night can be held by only one successful reservation transaction.
- Pending reservations are not confirmed until server-side payment verification succeeds.
- Razorpay integration is Test Mode only.

## API documentation maintenance

Update the OpenAPI document when adding or changing production routes. Keep `endpoints.md` synchronized with middleware access, validation, request schemas, status codes and side effects. Test documented routes with automated contract/API tests.
