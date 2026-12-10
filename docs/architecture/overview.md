# Hotel Elara — System Architecture

## Overview

Hotel Elara is a React/Vite hotel web application backed by a Node.js/Express REST API. The API is the security and business-logic boundary. It owns validation, authentication, room and booking workflows, payment verification, media operations, and access to persistence.

## Runtime architecture

```mermaid
flowchart TB
  Guest[Guest Browser] --> React[React + Vite]
  Admin[Admin Browser] --> React
  React -->|HTTPS / JSON / cookies| API[Express API]
  API --> Auth[Auth / OTP / Session Services]
  API --> Domain[Room / Booking / Admin / Content Services]
  Domain --> Repo[Repository Interface]
  Repo --> DDB[(Amazon DynamoDB)]
  API --> S3[(Private Amazon S3)]
  API --> Mail[Email Provider: SES or Brevo]
  API --> SMS[IndiaHost SMS OTP]
  API --> CR[Cloudinary Profile Photos]
  API --> Pay[Razorpay Test Mode]
  API --> Obs[Structured Logs / Metrics]
```

The browser never receives AWS credentials and never calls DynamoDB directly.

## Application layers

| Layer | Location | Responsibility |
|---|---|---|
| Browser application | `client/src` | Public website, guest account and admin portal |
| API composition | `server/src/app.js` | Middleware, route registration, health endpoints, centralized errors |
| HTTP routes | `server/src/routes` | HTTP mapping, route-level controls and service calls |
| Validation | `server/src/validators` | Zod request schemas |
| Domain services | `server/src/services` | Booking, room, payment, auth, content and notification workflows |
| Persistence | `server/src/repositories` | DynamoDB and development-only in-memory implementations |
| AWS config | `server/src/config` | Environment, DynamoDB and S3 clients |
| Observability | `server/src/observability` | Request context, metrics, errors, readiness and alert hooks |

## Data persistence

Production uses one DynamoDB table, `hotel-elara-main`, in `ap-south-1`. It uses a composite `PK` / `SK` key and GSIs `GSI1`, `GSI2` and `GSI3`. See [DynamoDB schema](../database/schema.md) for item key formats and access patterns.

Development can use `DATA_STORE=memory`; this is volatile, test/development-only, and rejected in production. The repository interface lets services use the same domain contracts with either persistence adapter.

## Booking consistency

A room-night reservation is represented by a record keyed under `ROOM#<roomId>` and `NIGHT#YYYY-MM-DD`. Booking creation writes the pending booking and all required room-night holds in a DynamoDB transaction with conditional writes. This prevents two concurrent requests from successfully holding the same room-night. A pending hold becomes active only after server-side verification of captured Test Mode payment. Expired holds are released synchronously by application requests; DynamoDB TTL is not used to decide availability.

Dates use ISO calendar values (`YYYY-MM-DD`) and checkout is exclusive.

## Authentication and trust boundaries

- The server owns account roles and loads them from DynamoDB on authenticated requests.
- Passwords use Argon2id; OTP values are stored as HMACs; opaque session and CSRF tokens are stored as SHA-256 hashes.
- The session cookie is HTTP-only and SameSite Strict; it is Secure in production.
- State-changing API requests require an allowed Origin and, for authenticated operations, a CSRF token.
- Admin APIs require a server-validated ADMIN role.
- Public browser code never receives AWS IAM credentials or payment secrets.

## External providers

- Email: Amazon SES SMTP by default, with Brevo SMTP/API adapters.
- SMS: IndiaHost adapter, when configured.
- Media: private S3 for room/public website assets; Cloudinary for authenticated profile photos.
- Payment: Razorpay Standard Checkout Test Mode only. Live payments are not supported by the current configuration.

## Hosting

The repository includes Vercel configuration for the Vite client and Express API under one project, routing `/api/*` to the server and other paths to the client. AWS data services remain in their configured regions independently of the hosting provider.

## Chatbot — separate feature branch

Elaryn 2.0 exists on `feature/elaryn-2-chatbot`, not the current `main` branch. Its proposed flow is:

```mermaid
flowchart TB
  Widget[React Elaryn Widget] -->|POST /api/chatbot/messages| Express[Express Gateway]
  Express -->|SigV4 RecognizeText| Lex[Amazon Lex V2 - us-east-1]
  Lex -->|Fulfillment code hook| Lambda[AWS Lambda - Python 3.12]
  Lambda -->|Read-only Query| DDB[(Hotel Elara DynamoDB - ap-south-1)]
  Lambda --> Lex
  Lex --> Express
  Express --> Widget
```

The Lambda handler is read-only for hotel data. It may return room discovery, indicative rates, date-based availability, hotel information and published facilities. Booking creation, cancellation, account data and final pricing remain in the authenticated Express booking workflows.

Release boundary: the chatbot branch/PR is not merged into `main`. The branch documentation reports that local Lex calling is configured, while the deployed Express hosting identity still needs verification and scoped `lex:RecognizeText` access. Branch code and deployed Lambda code must not be assumed identical; deploy and verify Lambda separately before treating branch-only follow-up parsing as live.
