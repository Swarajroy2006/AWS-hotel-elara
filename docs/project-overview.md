# Hotel Elara — Project Overview

## Project summary

**Hotel Elara — Stay Beyond Expectations** is a hotel discovery, reservation and management web application. It provides public room discovery and booking, guest accounts, administrative hotel operations, and integrations for persistence, media, notifications and payment testing.

## Objectives

1. Present hotel information and room inventory through a responsive website.
2. Let guests register, sign in, view rooms, check date availability, create and manage reservations.
3. Give administrators controlled tools to manage rooms, bookings, guests, content and operational reporting.
4. Persist production application data in Amazon DynamoDB.
5. Store room and website media in private Amazon S3.
6. Keep business rules in the Express backend so website and future conversational interfaces share the same source of truth.
7. Provide an AWS Lex V2 virtual concierge as a separately tracked feature branch.

## User roles

### Guest
- Browse published hotel information and active room inventory.
- Filter rooms and request date-specific availability.
- Register and verify a contact channel.
- Sign in using password or OTP-based flow.
- Create a reservation and complete configured Test Mode checkout.
- View booking history, modify eligible bookings, cancel according to policy, and manage profile features.

### Administrator
- Sign in through the admin login flow.
- Manage room inventory, room status, images and booking operations.
- View guest information and booking records according to role permissions.
- Manage editorial content and public hotel information.
- Review audit logs, operational health, metrics and failed-payment information.

## Feature areas

| Area | Description |
|---|---|
| Public website | Home, rooms, room detail, about, dining, contact and shared layouts |
| Room catalog | Active room listing, detail, filters, rate and capacity display |
| Availability | Date-range availability using room-night reservation records |
| Booking | Server-side quote, temporary hold, payment verification, cancellation and completion |
| Guest account | Registration, contact verification, password/OTP login, profile, booking history |
| Admin portal | Dashboard, rooms, bookings, guests, reports, availability, content and operations |
| Editorial CMS | Dining, gallery, testimonials, facilities/settings content with publish lifecycle |
| Media | Private S3 room images and public website assets; Cloudinary profile photos |
| Notifications | Email through SES/Brevo and optional mobile OTP through IndiaHost |
| Payments | Razorpay Standard Checkout Test Mode only |
| Observability | Health/readiness, structured logs, request IDs, metrics, grouped errors and alerts |
| Virtual concierge | Elaryn 2.0 Lex/Lambda implementation on a separate unmerged feature branch |

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, Axios |
| Backend | Node.js, Express |
| Validation | Zod |
| Database | Amazon DynamoDB (single-table design) |
| AWS SDK | JavaScript SDK v3 |
| Media | Amazon S3, Cloudinary for profile photos |
| Email | Nodemailer with Amazon SES SMTP or Brevo |
| SMS | IndiaHost OTP API adapter |
| Payment | Razorpay Standard Checkout in Test Mode |
| Chatbot branch | Amazon Lex V2 + Python 3.12 AWS Lambda |
| Tests | Node test runner, Vitest, Python unittest |
| Lint/build | ESLint, Vite, Prettier |
| Hosting configuration | Vercel |

## Project status and boundaries

The current `main` branch contains the core website, Express API, DynamoDB repository, room and booking logic, authentication, admin operations, media adapters, provider integrations, documentation and tests.

Important limitations:
- The in-memory data store is volatile and must not be used in production.
- Cloud resources and provider credentials are provisioned outside application code; checked-in configuration does not prove live access.
- Razorpay is Test Mode only; no live payment flow is implemented.
- The contact form validates and accepts submissions but does not deliver messages, according to the repository README.
- Elaryn 2.0 is on a separate feature branch and is not part of the current main-branch release.
- The chatbot is read-only for room and facility data; it does not create/cancel bookings or expose guest booking records.
- Production readiness requires validating deployed identity, AWS access, provider configuration and end-to-end flows.

## Brand and design direction

- Name: **Hotel Elara**
- Tagline: **Stay Beyond Expectations**
- Visual direction: premium boutique hospitality, editorial layout, generous spacing and immersive photography.
- Palette: ivory, warm cream, deep forest green, charcoal and muted gold.
- Typography direction: elegant serif headings with a clean sans-serif body.

## Repository map

```text
client/       React/Vite web application
server/       Express API, domain services, repositories, Lambda source/tests
docs/         Architecture, API, AWS, database, chatbot and operations documentation
.github/      Continuous-integration workflows
```

## Development workflow

1. Install dependencies at the root with `npm install`.
2. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`.
3. Configure local data mode and a secure random `AUTH_HMAC_SECRET`.
4. Run both services with `npm run dev`.
5. Run tests with `npm test`, build with `npm run build`, lint with `npm run lint`.

See [README](../README.md), [system architecture](./architecture/overview.md), [DynamoDB schema](./database/schema.md), [API contract](./api/endpoints.md) and [AWS setup](./aws/setup.md).
