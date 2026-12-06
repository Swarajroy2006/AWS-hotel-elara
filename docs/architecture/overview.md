# Architecture overview

## Runtime shape

```text
React + Vite browser
        | HTTPS / JSON + HTTP-only session and CSRF cookies
        v
Express API (/api)
  routes -> Zod validation -> domain services -> repository
                                  |                 |
                                  |                 +-- development: in-memory seed
                                  +-- custom auth / OTP / sessions
                                  +-- S3 room-image operations
                                                    |
                                                    +-- production: DynamoDB single table
```

The browser never accesses DynamoDB or receives AWS credentials. Hotel pages, editorial CMS content (facilities, dining, gallery, testimonials, public site settings), room availability, bookings, profile changes, dashboard statistics, and inventory operations go through Express.

## Backend boundaries

- `server/src/routes/`: HTTP paths and request/response mapping.
- `server/src/validators/`: server-side request schemas.
- `server/src/services/`: authentication, OTP delivery, password/session management, booking, room, dashboard, S3 operations, and authenticated Cloudinary profile-photo storage.
- `server/src/repositories/`: DynamoDB and development-only memory persistence.
- `server/src/observability/`: `AsyncLocalStorage` request context, bounded-cardinality in-process metric registry, centralized DynamoDB command timing, error aggregator, cached provider health checks, and webhook alert hooks.
- `server/src/middleware/`: session authentication, role authorization, trusted-origin and CSRF checks.
- `server/src/config/`: environment parsing and DynamoDB/S3 SDK clients.

The server uses IAM role/default SDK credential-chain configuration. Static AWS access keys are not supported in the environment examples.

## Authentication boundaries

- Argon2id hashes passwords. Accounts may use email, mobile, or both, with a recorded primary registration channel. The server stores only HMACs of short-lived OTPs and SHA-256 hashes of opaque session and CSRF tokens.
- Users, contact uniqueness records, OTP challenges, and sessions use the existing DynamoDB single table. No new table or index is required.
- OTP purposes are isolated within the existing challenge key pattern, including registration, passwordless login, contact changes, and password recovery. Contact changes require current-password reauthentication and do not claim the new unique-contact lock until OTP verification succeeds.
- SMTP email is sent through Nodemailer. Mobile delivery is an adapter boundary; no provider request format is assumed without the vendor's DLT API documentation.
- Session cookies are HTTP-only, SameSite Strict, scoped to `/api`, and Secure in production. Unsafe requests require an allowed `Origin` plus the session-bound CSRF double-submit token.
- The backend loads the role from DynamoDB for every authenticated request. Frontend route guards are UX only.
- Existing booking owner IDs can remain unchanged by importing each existing user with its old subject as the internal `userId`; booking reads also support the legacy `userSub` property.

## Frontend integration

`client/src/services/api/httpClient.js` is the shared Axios client. It includes credentials for HTTP-only cookies and sends the CSRF cookie value in `X-CSRF-Token` for unsafe requests. The existing React auth context initializes through `/auth/me`; it does not persist session secrets in browser storage.

## Runtime modes

- Development/test: `DATA_STORE=memory`; three sample rooms are loaded, with atomic in-process reservation behavior. Data is volatile and this mode refuses production.
- Production: set `DATA_STORE=dynamodb`, a region and table name, and configure the API's IAM role. Image management additionally needs a private S3 bucket.
- TTL is used only for eventual cleanup of OTP and session items. Application code enforces the recorded expiry during authentication and verification.

## Later chatbot work

Do not add chatbot endpoints/UI to this phase. A future Lex V2/Lambda integration should call the same room availability, room detail, and booking services through an authenticated internal adapter, rather than duplicating business rules or reading DynamoDB directly.
