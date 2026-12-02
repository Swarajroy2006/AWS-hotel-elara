# Hotel Elara Handoff

Updated after implementation and local verification. Source code is authoritative. No AWS resources or cloud credentials were available for verification.

## Project overview and architecture

- JavaScript monorepo: React 18/Vite client in `client/`; Express 4 API in `server/`.
- Frontend calls the API through a shared Axios client. Database access and business logic remain in server services/repositories.
- Server supports a volatile development memory repository and an AWS SDK v3 DynamoDB repository. Production refuses the memory repository.
- Cognito handles account credentials and verified access tokens. S3 stores room images; the API does not expose AWS credentials.
- Chatbot/Lex/Lambda behavior was not implemented.

## Feature status

| Area | Status | Current behavior and limitations |
|---|---|---|
| Public hotel website | Completed | Home, hotel information, facilities, dining, contact, room listing/detail, responsive navigation and footer are present. Some editorial information remains static. |
| Room browsing and availability | Completed locally | Room catalog/detail and date availability use backend APIs. Date search excludes occupied room-nights. Local mode uses sample rooms in memory. |
| Registration, login, recovery, logout | Partial | Cognito-backed flows and HTTP-only cookies are implemented, but cannot be verified or used until a Cognito pool/client is configured. MFA/challenge sign-in is not implemented. |
| Guest profile and bookings | Partial | Protected profile/history/detail/cancel flows and server ownership checks are implemented; Cognito configuration is required. |
| Admin dashboard and management | Partial | Live API-backed overview, room CRUD/archive/restore, image management, booking filters and status actions are implemented. Requires a configured admin Cognito group and AWS services for production. |
| Express API and validation | Completed locally | Layered routes/services/repositories, Zod validation, centralized safe errors, security headers, CORS, rate limits and health endpoint. |
| DynamoDB | Partial | SDK v3 repository and CloudFormation schema are implemented. No AWS table was provisioned or queried in this execution. |
| Cognito | Partial | JWT signature/issuer/client/token-use/expiry validation and group-based admin authorization are implemented. No pool/client is configured or verified. |
| S3 room images | Partial | Admin-only upload through the API, MIME/signature/size validation, S3 keys/metadata and short-lived read URLs are implemented. No bucket was provisioned or tested. |
| Booking engine | Completed locally; AWS path unverified | Server pricing, UTC date validation, conditional room-night writes, cancellation release, ownership checks and memory-store concurrency tests. |
| Payments | Not Implemented | No payment processor or payment API is configured. Dashboard indicates payment processing is unavailable. |
| Contact message delivery | Partial | Client form validates, but there is no configured delivery service/API. |
| Automated tests/build | Completed locally | 11 backend tests and production client build passed. No cloud integration tests were run. |
| Chatbot | Not Implemented by design | Do not add chatbot UI, Lex intents, Lambda handlers, or canned chatbot responses in this phase. |

### Baseline history and discrepancy

At the start of this work, root `ai.md` was absent, so a baseline handoff was created after inspecting the code. That initial inventory incorrectly said `.env.example` files were missing. A later inspection found pre-existing hidden examples; they have since been replaced with current, secret-free examples at `server/.env.example` and `client/.env.example`. The baseline's description of an unimplemented API is historical; the sections below describe current code.

## Frontend implementation

- Shared API client uses HTTP-only cookie credentials and refreshes sessions through the API; no access token is stored in browser storage.
- Public room listing, detail and booking search use backend room/availability data.
- Sign-in, registration/confirmation, password recovery, guest account and protected routes are wired to API services.
- Admin pages load dashboard metrics, room inventory/images and bookings from backend APIs. Room status supports archive and restore; destructive actions request confirmation.
- Loading, empty and error states are present in the primary API-driven screens.
- Fixture mode is explicitly opt-in for local development; production workflows are not intended to use mock fixtures.

## Backend implementation

- Express app/server configuration, health endpoint, environment loading, CORS allowlist, Helmet, JSON parsing, cookies, rate limits and centralized error responses.
- Routes, validation, business services, repository adapters, Cognito auth middleware, date utilities and safe error helpers are separated.
- Memory repository seeds three development rooms; data is volatile and is not suitable for production.
- DynamoDB repository uses queries and transactions; production startup requires the configured DynamoDB data store.
- API error response shape: `{ "success": false, "error": { "code": "...", "message": "...", "fields": {} } }`. Internal stack traces are not sent to clients.

## AWS integration status

**No AWS resources were created, deployed, or verified.** AWS SDK integrations and CloudFormation definitions exist in the repository, but require the manual configuration below. The presence of names in configuration or templates is not evidence that resources exist.

### DynamoDB schema and access patterns

The CloudFormation template defines (but does not prove deployment of) table `hotel-elara-main`:

| Index | Partition key | Sort key | Access pattern |
|---|---|---|---|
| Base table | `PK` | `SK` | Room detail, booking detail and room-night reservations |
| `GSI1` | `GSI1PK` | `GSI1SK` | Room catalog and guest booking history |
| `GSI2` | `GSI2PK` | `GSI2SK` | Admin booking list |

Item keys:

- Room: `PK=ROOM#<roomId>`, `SK=META`; `GSI1PK=ROOMS`, `GSI1SK=<ACTIVE|ARCHIVED>#<roomId>`.
- Booking: `PK=BOOKING#<bookingId>`, `SK=META`; guest index `USER#<cognitoSub>` and admin index `BOOKINGS`, sorted by creation time and booking ID.
- Room-night reservation: `PK=ROOM#<roomId>`, `SK=NIGHT#YYYY-MM-DD`; stores booking ID and `ACTIVE`/`RELEASED` state.
- Guest credentials are never stored in DynamoDB. Booking records contain guest/room/price snapshots.

Catalog, guest bookings and admin bookings use index queries; details use key reads; availability uses consistent batch reads of the requested nights. Dashboard aggregation queries catalog/booking indexes; it does not use a table scan. See `docs/database/schema.md` for item attributes and limits.

### Cognito

- Required configuration: `COGNITO_USER_POOL_ID`, `COGNITO_APP_CLIENT_ID`; optional `COGNITO_APP_CLIENT_SECRET`; admin group defaults to `Admins`.
- API verifies Cognito access-token signature, issuer, app-client ID, token use and expiry. Admin authorization requires the server-verified configured Cognito group.
- Login/refresh tokens are in HTTP-only, SameSite=Strict cookies; production sets Secure. No public admin registration or role-promotion endpoint exists.
- Configure email sign-in/verification, given/family name attributes, self-service guest registration, `USER_PASSWORD_AUTH`, refresh token support, and a manually managed admin group. MFA/challenge flows are not supported.

### S3

- CloudFormation defines a private bucket with public access blocked and default encryption; actual bucket existence is unverified.
- `POST /api/admin/rooms/:roomId/images` accepts one multipart image (`image` field), JPEG/PNG/WebP only, checks signature and enforces `S3_UPLOAD_MAX_BYTES` (default 5 MiB).
- Images are uploaded by the API using server credentials; room records store object keys and metadata. API responses use short-lived presigned read URLs.
- Upload failure cleanup is attempted if metadata persistence fails. Configure least-privilege S3 access and inspect logs for cleanup failures.

## Booking behavior

- Check-in/check-out are validated as UTC `YYYY-MM-DD`; check-in must be after the current UTC date, checkout later than check-in, and checkout is not an occupied night.
- Maximum stay is 98 occupied nights, so create transaction contains at most 100 DynamoDB operations: room-active condition, booking put, and one conditional reservation put per night.
- Booking totals are computed server-side as `pricePerNight * nights`; booking captures guest/room and historical price snapshots.
- Booking creation checks availability then relies on DynamoDB conditional transactional writes to prevent concurrent double-booking. Memory repository concurrency is locally tested; DynamoDB transaction behavior was not cloud-tested.
- Cancellation is allowed before check-in and atomically marks booking cancelled/releases reservations. Repeated cancellation is idempotent and historical booking data remains.
- Status transitions:
  - `CONFIRMED -> CANCELLED` before check-in, by owning guest or admin.
  - `CONFIRMED -> COMPLETED` after check-out, admin only.
  - New bookings are immediately `CONFIRMED`; `PENDING` is not generated. Cancelled/completed bookings cannot transition again.

## API endpoints

Base path `/api`. Successful responses use `{ "success": true, ... }`. See `docs/api/endpoints.md` for request fields, response details and validation.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /health` | Public | Liveness and selected data-store mode; not cloud connectivity |
| `POST /auth/register`, `/auth/confirm`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password` | Public; sensitive flows rate-limited | Cognito guest signup/session/recovery |
| `GET /auth/me` | Optional session | Current authentication/profile/group state |
| `PATCH /auth/me` | Guest | Update allowed profile attributes |
| `GET /rooms`, `GET /rooms/:roomId`, `GET /rooms/:roomId/availability` | Public | Room catalog/detail and availability |
| `POST /bookings`, `GET /bookings`, `GET /bookings/:bookingId`, `POST /bookings/:bookingId/cancel` | Guest; booking detail/cancel requires ownership | Create and manage own reservations |
| `GET /admin/dashboard`, `GET /admin/rooms`, `GET /admin/rooms/:roomId`, `GET /admin/bookings` | Admin group | Dashboard, inventory and booking list |
| `POST /admin/rooms`, `PUT /admin/rooms/:roomId`, `DELETE /admin/rooms/:roomId`, `PATCH /admin/rooms/:roomId/status` | Admin group | Create/edit/archive/restore rooms |
| `POST /admin/rooms/:roomId/images`, `DELETE /admin/rooms/:roomId/images` | Admin group | Add/remove room images |
| `PATCH /admin/bookings/:bookingId/status` | Admin group | Cancel or complete an eligible booking |

## Environment variables

`server/.env.example`:

- `PORT`, `NODE_ENV`, `CLIENT_ORIGINS`, `DATA_STORE` (`memory` for local development; `dynamodb` for production).
- `AWS_REGION`, `DYNAMODB_TABLE_NAME`, `DYNAMODB_ROOMS_INDEX`, `DYNAMODB_GUEST_BOOKINGS_INDEX`, `DYNAMODB_ADMIN_BOOKINGS_INDEX`.
- `COGNITO_USER_POOL_ID`, `COGNITO_APP_CLIENT_ID`, optional `COGNITO_APP_CLIENT_SECRET`, `COGNITO_ADMIN_GROUP`.
- `S3_BUCKET_NAME`, `S3_UPLOAD_MAX_BYTES`.

`client/.env.example`:

- `VITE_API_BASE_URL` (default local API URL), `VITE_APP_NAME`, `VITE_USE_FIXTURES` (opt-in local fixtures).

Never put AWS credentials or Cognito client secrets in Vite variables or source control. Use AWS role/credential-chain configuration on the server.

## Documentation and infrastructure

- Setup and operational guidance: `README.md`.
- API contract: `docs/api/endpoints.md`.
- Architecture: `docs/architecture/overview.md`.
- DynamoDB schema and booking model: `docs/database/schema.md`.
- AWS/Cognito/S3 setup: `docs/aws/setup.md`.
- Resource template (table and bucket definitions only): `docs/aws/dynamodb-s3.yml`.
- The template does not create Cognito, API compute, IAM runtime roles, DNS, or deployment pipelines.

## Files and dependencies

Implementation files present/updated include:

- API/config/auth/data: `server/src/app.js`, `server/src/server.js`, `server/src/config/{environment.js,aws.config.js,dynamodb.config.js}`, `server/src/middleware/auth.js`, `server/src/routes/{admin-routes.js,auth-routes.js,booking-routes.js,room-routes.js}`, `server/src/services/{auth-service.js,hotel-service.js,s3-service.js}`, `server/src/repositories/{index.js,memory-repository.js,dynamodb-repository.js}`, `server/src/validators/schemas.js`, `server/src/utils/{app-error.js,async-handler.js,dates.js}`, `server/src/data/development-rooms.js`.
- Client integration: `client/src/App.jsx`, `client/src/routes/{AppRouter.jsx,ProtectedRoute.jsx}`, `client/src/context/AuthContext.jsx`, `client/src/services/api/`, `client/src/components/booking/BookingSearchBar.jsx`, public room pages, auth pages, `client/src/pages/booking/GuestAccountPage.jsx`, `client/src/pages/admin/AdminDashboardPage.jsx`, and dashboard/public layouts.
- Tests: `server/tests/{api.test.js,booking.test.js,security-validation.test.js}`.
- Docs/config: root `ai.md`, `README.md`, `server/.env.example`, `client/.env.example`, and files listed in Documentation above.
- Final room restore change also modified `client/src/services/api/adminService.js`, `server/src/routes/admin-routes.js`, `server/src/services/hotel-service.js`, `server/tests/booking.test.js`, and `docs/api/endpoints.md`.
- No files were intentionally deleted.

Server dependencies include AWS SDK v3 clients, `aws-jwt-verify`, `cookie-parser`, `cors`, `dotenv`, `express`, `express-rate-limit`, `helmet`, `multer`, and `zod`. Client uses its existing React/Vite, Axios and UI dependencies. No dependency manifest was changed in the final room-restore follow-up.

## Verification actually performed

- `npm test`: **passed**, 11 tests, 0 failures. Covers API health/public rooms, booking price snapshot, concurrent memory-store reservation attempts, cancellation/release/idempotency, guest ownership, archive/restore, date/stay limits, admin group authorization, unauthenticated middleware and image validation.
- `npm run build`: **passed**, Vite production bundle built.
- `git diff --check`: passed after final documentation and code edits.
- Local HTTP smoke checks: `GET http://127.0.0.1:5000/api/health` returned `{ "success": true, "status": "ok", "dataStore": "memory" }`; Vite returned HTTP 200 on port 5174 (5173 was already occupied).
- Earlier local browser verification passed for home, room list/detail, availability, unauthenticated reserve redirect and protected account redirect.
- AWS-backed Cognito, DynamoDB and S3 flows were not executed. No claim is made that cloud resources exist or work.
- Runtime observed: Node `v20.18.0`; AWS SDK emitted a forward-looking warning that versions published after early January 2027 require Node 22 or later.
- Dependency installation previously reported 2 moderate server advisories and 4 client advisories; no audit remediation was performed.

## Known limitations and remaining work

1. Provision/configure AWS resources and server IAM role; deploy the provided data template only after reviewing it.
2. Configure Cognito app client, user pool, admin group and production HTTPS origins.
3. Configure private S3 bucket and validate upload/read/delete workflows in a non-production AWS account.
4. Run DynamoDB transactional booking/cancellation and Cognito/S3 integration tests against non-production resources.
5. Contact form does not deliver messages; payments and MFA are not implemented.
6. Admin booking list/dashboard aggregate queried data in the current API; add pagination/scale-specific aggregation before operating at large booking volumes.
7. Review reported dependency advisories and update the supported Node runtime before the AWS SDK's announced Node 22 minimum takes effect.

## Future chatbot recommendation

Do not implement the chatbot in this phase. If added later, Lex V2/Lambda should call authenticated or narrowly scoped backend business services for room search, availability, booking and hotel information. Do not duplicate booking rules or use hardcoded room/booking data in chatbot handlers.

## Original baseline

The initial assessment recorded on 2026-12-03 described the repository before implementation: public pages existed but API, AWS-backed persistence, auth, admin/guest workflows, booking engine and tests were missing. It is retained here as history; current status is documented above.
