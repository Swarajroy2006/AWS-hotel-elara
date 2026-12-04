# Hotel Elara - AI Handoff Document

Source code and checked-in configuration are authoritative. This repository has not been connected to verified AWS resources or credentials.

## Current authentication implementation

The current application uses custom Express authentication backed by the existing DynamoDB single table. Passwords are Argon2id hashes; OTPs are HMAC-hashed, short-lived, and attempt-limited; opaque session and CSRF tokens are stored only as SHA-256 hashes. HTTP-only SameSite cookies, trusted-origin checks, session-bound CSRF validation, and server-loaded `GUEST`/`ADMIN` roles protect API requests.

SMTP email delivery uses Nodemailer. Mobile OTP delivery is deliberately pending the selected DLT provider's official API documentation and credentials; the application does not fabricate a provider request or report a successful send. Users, contact locks, OTP challenges, sessions, and the one-time admin-bootstrap marker are item types in the existing `PK`/`SK` table. No new table, GSI, or booking migration is required.

The profile importer at `server/scripts/import-user-profiles.js` preserves each legacy subject as `userId`, imports profile data only, assigns `GUEST`, clears verification, and requires a password reset. This preserves existing booking owner keys without modifying or deleting booking records. Initial administrator provisioning requires a server-only one-time token and a verified active account; existing administrators can then promote/demote other eligible accounts through the CSRF-protected admin role endpoint.

Active application code, manifests, lockfiles, environment examples, and current documentation have no remaining Cognito dependency; legacy mentions below are historical only. Backend validation passes 35 tests, and the frontend production build succeeds. Live AWS, SMTP, and DLT SMS behavior requires separate configuration and integration tests. See the current [README](./README.md), [API contract](./docs/api/endpoints.md), [DynamoDB schema](./docs/database/schema.md), [architecture](./docs/architecture/overview.md), and [AWS/delivery setup](./docs/aws/setup.md) for active instructions.

## Historical pre-custom-auth snapshot (superseded)

Every section below is retained as a historical audit snapshot from 2026-12-03. Its authentication provider, environment, test-status, and deployment statements predate the implementation above and must not be used as current setup guidance.

## 1. Project Overview

- **Project:** Hotel Elara (`AWS-hotel-elara`)
- **Purpose:** A hotel booking and management website for public room discovery, guest reservations and account management, and hotel administration.
- **Current development stage:** Early implementation with a substantial React and Express foundation. Public UI, room browsing, guest booking flows, admin management, and a memory-backed development repository are implemented. Cognito, DynamoDB, and S3 integrations are coded but are cloud-configuration dependent and unverified.
- **Main implemented features:**
  - Responsive public hotel website and room catalog/details.
  - Date and capacity-aware room availability.
  - Cognito-facing guest registration, verification, login, logout, refresh, profile, and password recovery flows.
  - Separate guest/admin login modes; admin login checks the signed Cognito access token and configured group on the server before setting cookies.
  - Guest profile and booking history/cancellation.
  - Admin dashboard, room create/edit/archive/restore, image upload/delete, booking filtering, cancellation and completion.
  - Memory repository for local development and tests.
  - DynamoDB single-table repository and CloudFormation template.
- **Implementation status:** Frontend production build and backend tests pass in the current working tree. Cognito, DynamoDB, and S3 integration remain **unverified** because live AWS configuration is not available.

## 2. Technology Stack

### Currently implemented

| Area | Technology |
|---|---|
| Frontend | React 18, React Router 6, Vite 5, Axios |
| Styling | Tailwind CSS 3, PostCSS, Autoprefixer |
| Icons | Lucide React |
| Backend | Node.js ES modules, Express 4 |
| Validation | Zod |
| Authentication | Amazon Cognito SDK, `aws-jwt-verify`, HTTP-only cookies |
| AWS SDK | AWS SDK for JavaScript v3: DynamoDB, DynamoDB Document, Cognito Identity Provider, S3, S3 Request Presigner |
| Storage repository | Development in-memory repository; DynamoDB repository |
| Infrastructure template | AWS CloudFormation YAML |
| Security middleware | Helmet, CORS, `express-rate-limit`, cookie-parser |
| File upload | Multer with memory storage |
| Testing | Node.js built-in `node:test` runner |
| Process runner | concurrently, nodemon |

### Configuration-dependent availability

- The chatbot folder structure is present, but no chatbot handler or API is implemented.
- Room-image functionality is coded but depends on a configured S3 bucket.
- Cognito functionality is coded but depends on a configured user pool and app client.
- Payment dependencies are not present.

### Planned technologies

- Amazon Lex V2 conversational chatbot.
- AWS Lambda chatbot fulfillment.
- SNS notifications.
- Amazon CloudWatch operational monitoring and alarms.
- Payment processing: provider not selected and not implemented.

## 3. Project Architecture

### Frontend architecture

- React application bootstrapped in `client/src/main.jsx`.
- `App.jsx` wraps the browser router, authentication context, and booking-search context.
- `AppRouter.jsx` separates public, auth, guest, and admin layouts.
- UI is componentized into layouts, shared components, room/booking components, pages, contexts, API services, constants, and utilities.
- Public editorial content and local room fixtures may remain static/client-side; live room inventory is fetched from Express by default.

### Backend architecture

- Express entry point is `server/src/server.js`; application setup is in `server/src/app.js`.
- HTTP flow: route -> Zod validation -> service -> repository.
- Middleware handles Cognito verification and admin group authorization.
- Repositories provide a memory implementation or DynamoDB implementation.
- `app.locals.repository` is injected into route handlers for testability.

### Database architecture

- Development: in-process `MemoryRepository` seeded with three rooms.
- Production mode: DynamoDB single-table repository.
- The CloudFormation template provisions the table and S3 bucket, but it does not prove that these resources are deployed.
- No relational database is implemented.

### AWS integration architecture

```mermaid
flowchart LR
  Browser["React + Vite"]
  API["Express API"]
  Memory["In-memory repository (development)"]
  DDB["DynamoDB (coded; unverified)"]
  Cognito["Cognito (coded; unverified)"]
  S3["S3 room images (coded; unverified)"]
  Lex["Lex V2 - planned"]
  Lambda["Lambda fulfillment - planned"]

  Browser -->|"JSON + HTTP-only cookies"| API
  API --> Memory
  API -.-> Cognito
  API -.-> DDB
  API -.-> S3
  Lex -. "future" .-> Lambda
  Lambda -. "future: existing services" .-> API
```

The Cognito, DynamoDB, S3, Lex, and Lambda edges marked as coded or planned are not evidence of live resources.

### Frontend-to-backend communication

- Shared Axios client: `client/src/services/api/httpClient.js`.
- Default base URL: `http://localhost:5000/api`.
- Cookies are included with `withCredentials: true`.
- Axios retries one request after a call to `/auth/refresh` if a 401 occurs.
- The browser is not given AWS credentials or direct DynamoDB/S3 access.

### Authentication architecture

- Cognito access and refresh tokens are stored in HTTP-only cookies.
- Server middleware verifies Cognito access JWT signature, issuer, app client, token use, and expiry.
- Admin authorization is based on the verified `cognito:groups` claim.
- The frontend role gate improves UX but is not trusted for authorization.

## 4. Complete Project Structure

```text
/
|-- README.md
|-- ai.md
|-- package.json
|-- package-lock.json
|-- skills-lock.json
|-- .gitignore
|-- .agents/skills/
|   |-- frontend-design/
|   |-- java-docs/
|   |-- systematic-debugging/
|   |-- vercel-react-best-practices/
|   |-- web-design-guidelines/
|   `-- webapp-testing/
|-- client/
|   |-- .env.example
|   |-- index.html
|   |-- package.json
|   |-- package-lock.json
|   |-- postcss.config.js
|   |-- tailwind.config.js
|   |-- vite.config.js
|   |-- public/images/
|   `-- src/
|       |-- App.jsx
|       |-- main.jsx
|       |-- components/
|       |-- constants/
|       |-- context/
|       |-- layouts/
|       |-- pages/
|       |-- routes/
|       |-- services/api/
|       |-- styles/
|       `-- utils/
|-- server/
|   |-- .env.example
|   |-- package.json
|   |-- package-lock.json
|   |-- src/
|   |   |-- app.js
|   |   |-- server.js
|   |   |-- config/
|   |   |-- controllers/       # placeholder `.gitkeep`; no controllers implemented
|   |   |-- data/
|   |   |-- middleware/
|   |   |-- models/            # placeholder `.gitkeep`; no data models module
|   |   |-- modules/           # empty placeholder folders
|   |   |-- repositories/
|   |   |-- routes/
|   |   |-- services/
|   |   |-- utils/
|   |   |-- validators/
|   |   `-- lambda/chatbot-fulfillment/ # placeholder only
|   `-- tests/
|       |-- api.test.js
|       |-- booking.test.js
|       `-- security-validation.test.js
`-- docs/
    |-- api/endpoints.md
    |-- architecture/overview.md
    |-- aws/dynamodb-s3.yml
    |-- aws/setup.md
    `-- database/schema.md
```

Important placeholder directories include `server/src/controllers`, `server/src/models`, `server/src/modules/*`, `server/src/chatbot/*`, `server/lambda/chatbot-fulfillment`, and many matching `client/src` subdirectories containing only `.gitkeep`.

## 5. Frontend Implementation

| Feature | Status | Actual implementation |
|---|---|---|
| React/Vite setup | **Completed** | React 18, Vite 5, strict mode, browser router, Tailwind/PostCSS configured. |
| Routing | **Completed** | Public, auth, guest and admin routes are declared in `AppRouter.jsx`. |
| Public layouts/pages | **Completed locally** | Home, rooms, room details, facilities, dining, about, contact, and not-found. |
| Auth pages | **Partial** | Guest login and registration/verification call Cognito-facing APIs. Admin login uses the same pool/client and verifies the configured Cognito group server-side before setting cookies. Live auth requires configuration. |
| Guest dashboard | **Partial** | `/account` supports profile and bookings, cancellation, and server-owned booking history. |
| Admin dashboard | **Partial** | `/admin` supports overview, room, and booking views. Live behavior requires Cognito admin membership and configured repository/cloud services. |
| Shared components | **Completed** | Buttons, facility cards, section headers, status banner, navbar, footer, room cards, lightbox and booking search bar. |
| State management | **Completed locally** | React context is used for auth and booking-search state; no Redux or external store. |
| Styling | **Completed** | Tailwind utility classes plus custom global CSS and Elara theme configuration. |
| API client | **Partial** | Axios credentials and refresh interceptor are implemented; not end-to-end verified with live auth/AWS. |
| Form handling | **Completed locally** | Controlled React forms with client validation and server error rendering. |
| Loading/error handling | **Completed locally** | Page/service loading states and displayed API error messages are present; no global error boundary. |
| Mobile layout | **Completed** | Responsive navigation, shorter mobile header, fluid containers, 44px button/control targets, 16px mobile form text, 2-column guest account navigation, compact admin header and horizontally scrollable admin tables. Public/auth routes were checked at 320px and 375px widths in a local browser. |

Frontend routes:

- `/`, `/rooms`, `/rooms/:roomId`, `/facilities`, `/dining`, `/about`, `/contact`
- `/login`, `/register`, `/forgot-password`
- `/account`
- `/admin`

Public fixture mode is optional and only enabled by `VITE_USE_FIXTURES=true` in Vite development mode. It is not the default live room path.

## 6. Backend Implementation

| Area | Status | Actual implementation |
|---|---|---|
| Express setup | **Completed locally** | JSON parser, CORS, Helmet, cookie parser, request logging, health route and centralized errors. |
| Server entry point | **Completed** | `server/src/server.js` starts the app except under `NODE_ENV=test`. |
| Application configuration | **Completed** | Environment parsing and repository/AWS client configuration are implemented. |
| API routes | **Completed locally** | Auth, rooms, bookings and admin routes are implemented. |
| Controllers | **Not Implemented** | Routes call services directly; controller folder is only a placeholder. |
| Services | **Completed locally** | `hotel-service.js` and `auth-service.js`; S3 logic is in `s3-service.js`. |
| Middleware | **Completed locally** | Auth verification and admin authorization; no unrelated middleware framework. |
| Repositories | **Completed locally** | Memory and DynamoDB repository implementations. |
| Models | **Not Implemented** | Plain objects and Zod schemas are used instead of model classes. |
| Validators | **Completed** | Zod schemas validate auth, profile, room, booking and availability inputs. |
| Error handling | **Completed** | Zod, Multer, Cognito, `AppError`, 404 and 500 handling; no stack traces in API responses. |
| Logging | **Partial** | Console request/error logging only. No structured logger or CloudWatch integration. |
| Security configuration | **Partial** | Helmet, CORS allowlist, rate limits, cookie flags, JWT validation and server-side authorization are present. |

No separate controller/module implementation exists behind the placeholder directories. Working domain behavior is in `server/src/services/hotel-service.js`, `server/src/services/auth-service.js`, route files and repositories.

## 7. Database Architecture

### DynamoDB

**Status: Implemented but unverified.**

The CloudFormation template defines:

- Table: `hotel-elara-main`
- Billing: on-demand
- Primary partition key: `PK` (string)
- Primary sort key: `SK` (string)
- GSI1: partition `GSI1PK`, sort `GSI1SK`, all projections
- GSI2: partition `GSI2PK`, sort `GSI2SK`, all projections
- Server-side encryption and point-in-time recovery enabled.

Data layouts:

| Entity | Base keys | Index keys |
|---|---|---|
| Room | `PK=ROOM#<roomId>`, `SK=META` | `GSI1PK=ROOMS`, `GSI1SK=<ACTIVE\|ARCHIVED>#<roomId>` |
| Booking | `PK=BOOKING#<bookingId>`, `SK=META` | `GSI1PK=USER#<sub>`, `GSI1SK=<createdAt>#<bookingId>`; `GSI2PK=BOOKINGS`, `GSI2SK=<createdAt>#<bookingId>` |
| Room-night reservation | `PK=ROOM#<roomId>`, `SK=NIGHT#YYYY-MM-DD` | None |

Access patterns implemented:

- Room catalog: GSI1 query.
- Room detail: consistent base-table `GetItem`.
- Night occupancy: base-table consistent `BatchGetItem`.
- Guest booking history: GSI1 query.
- Admin booking list: GSI2 query.
- Booking detail: consistent base-table `GetItem`.

Booking creation uses a DynamoDB transaction with a room-active condition, booking put, and conditional room-night puts. It rejects occupied nights and concurrent double bookings. Cancellation transactionally updates the booking and room-night records. Maximum stay length is 98 nights, keeping creation below the DynamoDB 100-action limit.

The repository can use these structures, but no AWS table was deployed or queried in this work.

## 8. AWS Integration Status

| AWS Service | Intended Purpose | Actual Implementation | Status |
|---|---|---|---|
| DynamoDB | Hotel data and bookings | Existing table is active with PK/SK, GSI1 and GSI2; app's read-only room query succeeded and returned zero records | **Read verified; writes unverified** |
| Cognito | Authentication | Signup, confirmation, login, refresh, revoke, password recovery/profile APIs and JWT middleware | **Blocked: pool/client IDs absent; AWS access denied pool discovery** |
| S3 | Room images | Admin uploads/deletes, signature validation, metadata keys and presigned reads | **Blocked: bucket not configured; AWS access denied bucket discovery/creation** |
| Lambda | Future chatbot fulfillment | Placeholder directory and a default export/index file only | **Not implemented** |
| Lex V2 | Future chatbot | No implementation or resource configuration | **Planned** |
| SNS | Notifications | No implementation | **Planned** |
| CloudWatch | Monitoring | No resource integration or alarms; request console logging only | **Planned** |

The existing DynamoDB table was not modified or recreated. No Cognito pool/client IDs or S3 bucket name are configured in the local server environment; no Cognito or S3 resources were created.

## 9. Authentication and Authorization

- **Registration:** Implemented Cognito API flow; **Partial/Unverified**.
- **Email verification:** Implemented as a second signup step; **Partial/Unverified**.
- **Login:** Cognito `USER_PASSWORD_AUTH`; access/refresh cookies are set; **Partial/Unverified**.
- **Admin login:** Uses the same Cognito pool/client; server verifies the access JWT and configured admin group before setting cookies; unauthorized accounts receive 403. Live Cognito behavior is **Unverified**.
- **Logout:** Revokes refresh token when available and clears cookies; **Partial/Unverified**.
- **Refresh:** Refresh cookie/username flow; **Partial/Unverified**.
- **Password recovery:** Forgot-password and reset-password flows; **Partial/Unverified**.
- **JWT verification:** Implemented server-side with Cognito issuer/JWKS validation; **Partial/Unverified**.
- **Admin role:** Cognito group claim checked by backend login and API authorization; frontend `isAdmin` is only a navigation gate.
- **Guest authorization:** Booking reads/cancellation compare `request.user.sub` against the booking `userSub`.
- **Protected frontend routes:** Implemented with `ProtectedRoute`.
- **Protected backend routes:** Booking and auth profile routes require authentication; admin routes require authentication plus admin group.
- **Admin registration/promotion:** Not implemented. Staff must be manually added to the configured Cognito group.
- MFA and challenge sign-in: Not implemented.

## 10. Room Management

- **Room listing:** Completed locally through public `/api/rooms`.
- **Room details:** Completed locally through `/api/rooms/:roomId`.
- **Room filters:** Category, guest capacity, max price, bed type, amenities, sort and date availability are implemented.
- **Room creation:** Implemented through admin API and UI.
- **Room updates:** Implemented through complete `PUT` updates and UI edit form.
- **Archiving/restoring:** Implemented; booking history is retained.
- **Room photos:** S3-backed upload/delete API and admin UI are implemented but unverified.
- **Pricing:** Server `pricePerNight` snapshot and `totalPrice` calculation are implemented.
- **Amenities/features:** Stored and filtered/displayed in room records.
- **Availability:** Implemented using room-night reservation records.
- **Admin controls:** Implemented behind server-side admin authorization.

Room inventory in memory has three seed rooms; the frontend also has static fixture data if explicitly enabled. These are development/test records, not verified production inventory.

## 11. Booking System

| Feature | Status | Details |
|---|---|---|
| Date selection | **Completed locally** | Shared context and room-detail date inputs. |
| Availability checking | **Completed locally** | Public room-night availability endpoint and catalog date filter. |
| Booking creation | **Partial** | Implemented server-side; DynamoDB path unverified. |
| Booking confirmation | **Completed locally** | Creates `CONFIRMED` status directly; no payment or approval step. |
| Booking cancellation | **Completed locally** | Guest/admin cancellation and idempotent room-night release. |
| Booking history | **Partial** | Guest and admin list services/UI exist; Cognito and persistence need configuration. |
| Price calculation | **Completed locally** | Server uses room `pricePerNight * nights.length`; tax/payment not implemented. |
| Reservation records | **Partial** | Memory and DynamoDB room-night models are implemented. |
| Double-booking prevention | **Completed locally** | Memory check; DynamoDB conditional transaction. |
| Concurrent booking protection | **Partial** | Memory test exists; DynamoDB transactions coded but unverified. |
| Transaction handling | **Implemented but unverified** | DynamoDB transaction writes and cancellations. |

Dates must be valid UTC `YYYY-MM-DD`; check-in must be future, check-out later, and stay length at most 98 nights. Cancellation is prohibited after check-in. A checkout date is exclusive and is not reserved.

## 12. Admin Dashboard

The protected `/admin` route provides:

- Overview with live room, occupancy, booking-status and recent-booking statistics.
- Room search, create/edit forms, archive/restore actions and S3 image upload/delete controls.
- Booking search/filter controls and CANCELLED/COMPLETED status actions.

Data sources are `/api/admin/dashboard`, `/api/admin/rooms`, and `/api/admin/bookings`.

The route is accessible only after frontend auth checks and is independently protected by Cognito/JWT/admin middleware on the server.

Missing admin functionality:

- Staff account administration and role promotion.
- Dedicated guest management.
- Payment/refund management.
- Report exports and audit trails.
- Cloud dashboard integration and operational alerts.
- Real AWS integration verification.

## 13. Guest Dashboard

The protected `/account` route provides:

- Profile edit for given name, family name and phone number.
- Email display as read-only Cognito profile data.
- Upcoming and historical booking views.
- Booking cancellation for future confirmed stays.
- Navigation to room discovery.

Missing or limited:

- Detailed standalone booking page: only list/detail API support exists; frontend does not have a dedicated detail route.
- Payment/refund details.
- Guest preferences or loyalty features.
- Real end-to-end verified Cognito and persistence behavior.

## 14. API Documentation

Base path: `/api`. No API routes exist outside those listed below.

| Method | URL | Purpose | Auth | Authorization | Request | Response |
|---|---|---|---|---|---|---|
| GET | `/api/health` | API liveness/data-store mode | None | None | None | `{ success, status, dataStore }` |
| POST | `/api/auth/register` | Cognito guest signup | None, rate-limited | Guest public | `{ firstName, lastName, email, password }` | Success/message |
| POST | `/api/auth/confirm` | Confirm signup code | None, rate-limited | Guest public | `{ email, code }` | Success/message |
| POST | `/api/auth/login` | Cognito login and session cookies | None, rate-limited | Guest public | `{ email, password }` | Success/message |
| POST | `/api/auth/admin-login` | Cognito login for administrators | None, rate-limited | Configured Cognito admin group required before cookies are set | `{ email, password }` | Success/message or 403 |
| POST | `/api/auth/refresh` | Rotate access cookie | Refresh cookie | Session | None | Success/message |
| POST | `/api/auth/logout` | Revoke refresh token and clear cookies | Optional refresh | Public | None | `204` |
| POST | `/api/auth/forgot-password` | Start password recovery | None, rate-limited | Public | `{ email }` | Success/message |
| POST | `/api/auth/reset-password` | Complete password recovery | None, rate-limited | Public | `{ email, code, newPassword }` | Success/message |
| GET | `/api/auth/me` | Read optional session/profile | Optional | None/session | None | `{ authenticated, profile, groups, isAdmin }` |
| PATCH | `/api/auth/me` | Update Cognito profile | Access cookie/Bearer | Authenticated guest | `{ firstName?, lastName?, phoneNumber? }` | `{ success, profile }` |
| GET | `/api/rooms` | Filter active rooms | None | Public | Query filters | `{ success, rooms }` |
| GET | `/api/rooms/:roomId` | Active room details | None | Public | Room ID | `{ success, room }` |
| GET | `/api/rooms/:roomId/availability` | Check a date range | None | Public | `checkIn`, `checkOut`, optional `guests` | `{ success, available, ... }` |
| POST | `/api/bookings` | Create confirmed booking | Access cookie/Bearer | Authenticated guest | `{ roomId, checkIn, checkOut, guests }` | `{ success, booking }` |
| GET | `/api/bookings` | Guest booking history | Access cookie/Bearer | Authenticated guest | None | `{ success, bookings }` |
| GET | `/api/bookings/:bookingId` | Owned booking detail | Access cookie/Bearer | Booking owner | Booking ID | `{ success, booking }` |
| POST | `/api/bookings/:bookingId/cancel` | Cancel owned booking | Access cookie/Bearer | Booking owner | Booking ID | `{ success, booking }` |
| GET | `/api/admin/dashboard` | Live dashboard metrics | Access cookie/Bearer | Cognito admin group | None | `{ success, stats }` |
| GET | `/api/admin/rooms` | All rooms including archived | Access cookie/Bearer | Cognito admin group | None | `{ success, rooms }` |
| POST | `/api/admin/rooms` | Create room | Access cookie/Bearer | Cognito admin group | Validated room JSON | `{ success, room }` |
| GET | `/api/admin/rooms/:roomId` | Admin room detail | Access cookie/Bearer | Cognito admin group | Room ID | `{ success, room }` |
| PUT | `/api/admin/rooms/:roomId` | Update room | Access cookie/Bearer | Cognito admin group | Complete room JSON | `{ success, room }` |
| DELETE | `/api/admin/rooms/:roomId` | Archive room | Access cookie/Bearer | Cognito admin group | Room ID | `{ success, room }` |
| PATCH | `/api/admin/rooms/:roomId/status` | Activate/archive room | Access cookie/Bearer | Cognito admin group | `{ status }` | `{ success, room }` |
| POST | `/api/admin/rooms/:roomId/images` | Upload room image | Access cookie/Bearer, rate-limited | Cognito admin group | Multipart field `image` | `{ success, room }` |
| DELETE | `/api/admin/rooms/:roomId/images` | Delete room image | Access cookie/Bearer | Cognito admin group | `{ key }` | `{ success, deleted }` |
| GET | `/api/admin/bookings` | Filtered booking list | Access cookie/Bearer | Cognito admin group | `status`, `from`, `to`, `search` | `{ success, bookings }` |
| PATCH | `/api/admin/bookings/:bookingId/status` | Cancel/complete booking | Access cookie/Bearer | Cognito admin group | `{ status }` | `{ success, booking }` |

Errors use `{ success: false, error: { code, message, fields? } }`.

## 15. Dependencies

### Root

Production: none explicit.

Development: `concurrently`.

### Frontend production

- `axios`
- `lucide-react`
- `react`
- `react-dom`
- `react-router-dom`
- `hotel-elara` file dependency points to root

### Frontend development

- `@vitejs/plugin-react`
- `autoprefixer`
- `postcss`
- `tailwindcss`
- `vite`

### Backend production

- AWS SDK clients: Cognito, DynamoDB, lib-DynamoDB, S3, S3 request presigner
- `aws-jwt-verify`
- `cookie-parser`
- `cors`
- `dotenv`
- `express`
- `express-rate-limit`
- `helmet`
- `multer`
- `zod`
- `hotel-elara` file dependency points to root

### Backend development

- `nodemon`

No frontend test or lint dependency/script is configured. No lint script exists at any package level.

## 16. Environment Variables

### Client

| Variable | Purpose | Required | Application |
|---|---|---|---|
| `VITE_API_BASE_URL` | Express API base URL | Optional; default exists | React |
| `VITE_APP_NAME` | Display/application name | Optional | React |
| `VITE_USE_FIXTURES` | Enables static room fixtures in Vite dev mode | Optional; defaults false | React room service |

### Server

| Variable | Purpose | Required | Application |
|---|---|---|---|
| `PORT` | HTTP port | Optional; default 5000 | Express |
| `NODE_ENV` | Runtime mode | Optional | Express/runtime/store checks |
| `CLIENT_ORIGINS` | Exact CORS origins | Optional; localhost defaults | Express CORS |
| `DATA_STORE` | `memory` or `dynamodb` | Optional; memory outside production | Repository factory |
| `AWS_REGION` | AWS SDK region | Required for DynamoDB/S3 | AWS SDK clients |
| `DYNAMODB_TABLE_NAME` | DynamoDB table | Required for DynamoDB mode | DynamoDB repository |
| `DYNAMODB_ROOMS_INDEX` | Room GSI name | Optional; defaults GSI1 | DynamoDB repository |
| `DYNAMODB_GUEST_BOOKINGS_INDEX` | Guest booking GSI | Optional; defaults GSI1 | DynamoDB repository |
| `DYNAMODB_ADMIN_BOOKINGS_INDEX` | Admin booking GSI | Optional; defaults GSI2 | DynamoDB repository |
| `COGNITO_USER_POOL_ID` | Cognito pool | Required for auth | Cognito middleware/services |
| `COGNITO_APP_CLIENT_ID` | Cognito app client | Required for auth | Cognito middleware/services |
| `COGNITO_APP_CLIENT_SECRET` | Confidential app-client secret | Optional | Cognito token calls |
| `COGNITO_ADMIN_GROUP` | Cognito admin group | Optional; defaults `Admins` | Admin authorization |
| `S3_BUCKET_NAME` | Private room-image bucket | Required for images | S3 service |
| `S3_UPLOAD_MAX_BYTES` | Maximum upload size | Optional; default 5 MiB | Multer and image validation |

Actual `.env` files are ignored and should not be copied into documentation. No secret values are reproduced here.

## 17. Testing and Build Status

Existing tests:

- `server/tests/api.test.js`: health, public rooms, validation and unauthenticated checks across admin routes.
- `server/tests/booking.test.js`: server-priced booking, memory concurrency, cancellation, ownership, admin room/booking actions, archiving and date validation.
- `server/tests/security-validation.test.js`: admin claim check, unauthenticated auth rejection and image validation.

Scripts:

- Root test: `npm test` -> `npm run test --prefix server`
- Server test: `node --test`
- Root build: `npm run build` -> client Vite build
- No lint script.

Observed results:

- **Dependencies:** Client dependencies restored with `npm ci --prefix client`; no manifest or lockfile versions were changed.
- **Server tests:** 14 tests passed, 0 failed, including admin room/booking actions, unauthenticated checks across all admin API routes and Cognito-group membership checks.
- **Client build:** Vite production build passed after restoring the existing client lockfile dependencies with `npm ci --prefix client`. The initial build attempt failed because `tailwindcss` was missing.
- **Local browser checks:** Public/auth pages had no horizontal overflow at 375px, and admin login had no overflow at 320px. Guest/admin forms selected `/auth/login` and `/auth/admin-login` respectively; with Cognito configuration intentionally blank, both displayed the expected setup error. No browser JavaScript errors were observed.
- **Cognito authorization flow:** Not tested live. No claim is made that valid/invalid accounts were authenticated against AWS.
- **DynamoDB:** Existing configured table was inspected read-only and the app's room-index query succeeded; it contains zero room records. Local `server/.env` now selects this existing table with `DATA_STORE=dynamodb`; no table writes were made.
- **Cognito:** Not tested; pool/client settings are absent, and the current IAM credentials cannot list user pools.
- **S3:** No bucket was created; the current IAM credentials deny bucket discovery and bucket creation.
- Authenticated guest/admin dashboards and live account workflows were not browser-tested because Cognito credentials/configuration are unavailable.

The package manifests declare the dependencies restored in `node_modules`; `node_modules` remains untracked/ignored.

## 18. Known Issues and Limitations

- Mobile controls use 44px minimum targets and 16px mobile form text to reduce zoom and improve tap usability.
- No AWS account resources or credentials are verified.
- Cognito pool/client configuration is absent from the repository examples and cannot be verified.
- DynamoDB table/bucket may not exist until CloudFormation and manual setup are completed.
- Memory repository data is lost on restart and refuses to run in production.
- The development seed is separate from the static frontend fixtures and is not production inventory.
- Contact form is UI-only and no message delivery service is connected.
- Payments are not implemented.
- Chatbot folders and placeholder Lambda entry file exist, but no Lex/Lambda integration exists.
- SNS notifications and CloudWatch monitoring are not implemented.
- No frontend lint/test script or test suite is configured.
- No global frontend error boundary exists.
- The server uses console logging rather than structured logging.
- MFA/challenge Cognito flows are unsupported.
- There is no public guest-only reservation detail page, although guest detail API support exists.
- No real deployment, TLS, DNS or hosted frontend configuration is documented as already deployed.
- Admin dashboard UI and successful/unauthorized Cognito sign-in require a configured pool, app client and account membership in the admin group.
- Do not treat `docs/aws/dynamodb-s3.yml` as proof that resources exist.

## 19. Remaining Development Tasks

### Critical

1. Restore/verify dependencies from the existing lockfiles without adding new architecture.
2. Configure Cognito and run real signup, verification, login, refresh, logout and password recovery.
3. Deploy or provision DynamoDB and S3 and run real integration tests.
4. Seed real room inventory in DynamoDB; do not use memory seed records in production.
5. Add/verify a least-privilege IAM runtime role and exact CORS origin.
6. Implement and test end-to-end booking concurrency and cancellation in DynamoDB.

### High priority

1. Add focused frontend and backend test coverage once dependencies are restored.
2. Implement payment processing or explicitly remove placeholder payment messaging only when a provider is selected.
3. Connect contact form delivery through a real, approved service.
4. Add deployment health checks and environment validation for Cognito, DynamoDB and S3.
5. Add structured logging and CloudWatch alarms.
6. Implement dedicated guest booking detail UI if required.

### Medium priority

1. Improve room image lifecycle and orphan cleanup.
2. Add audit history for admin operations.
3. Add guest profile preferences and account management features.
4. Add admin guest management and staff role workflows without public role promotion.
5. Improve loading, error and stale-data UX.
6. Configure frontend linting and test scripts.

### Future improvements

1. Implement Lex V2 and Lambda chatbot fulfillment.
2. Add SNS notifications.
3. Add payment/refund provider.
4. Add export/reporting features.
5. Add operational dashboards and backup monitoring.

## 20. Future Chatbot Integration

The intended future chatbot architecture is:

- Amazon Lex V2 handles conversational recognition and slots.
- AWS Lambda fulfillment calls backend application logic through a server-side adapter.
- Lambda must use existing room availability, room detail, hotel information and booking services.
- Real-time room availability must come from the booking repository.
- Booking reads must preserve guest ownership and never expose another guest's data.
- Lex/Lambda must not read DynamoDB directly or duplicate booking business rules.
- Hotel information should use authoritative application content/services, not canned or fabricated answers.
- Prompt responses must handle unavailable inventory and booking conflicts.
- Cognito or an internal service identity must authorize Lambda/admin operations separately from public guest chat.

No chatbot implementation, Lex bot, Lambda deployment or chatbot API exists in the current repository.

## 21. Instructions for the Next AI Model

1. Read `ai.md` before making changes.
2. Inspect the current code before implementing features.
3. Do not rebuild completed functionality.
4. Preserve the existing React + Vite and Express architecture unless a justified change is necessary.
5. Implement DynamoDB through the backend, never directly from React.
6. Use Cognito for authentication if not already implemented.
7. Enforce admin authorization on the backend.
8. Use S3 for room-image storage.
9. Implement reliable booking and double-booking protection.
10. Keep the application responsive and maintainable.
11. Test actual functionality and report exact commands/results.
12. Update `ai.md` after every development phase.
