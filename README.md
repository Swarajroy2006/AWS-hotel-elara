# Hotel Elara

Hotel Elara is a React/Vite hotel website and Express API. Room discovery, booking, guest account, and admin operations use the API. DynamoDB is the persistent application store; the existing private S3 bucket stores room images and versioned public website media. Public objects are delivered only through short-lived API-generated presigned URLs.

## Status and boundaries

- The existing hotel pages, room discovery, availability, bookings, guest/admin dashboards, room management, and S3 image handling are preserved.
- Local media is imported from `client/src/assets/images` and bundled by Vite. Existing room records using `/images/<filename>` remain supported. After S3 assets are uploaded, `VITE_USE_S3_ASSETS=true` switches website images to the private-bucket presign endpoint.
- Local development can use a seeded in-memory repository. `DATA_STORE=memory` is for development/tests only and is rejected in production.
- Production auth records, user profiles, OTP challenges, sessions, bookings, room inventory, and reservations use the existing DynamoDB single-table design.
- Registration verifies email with a six-digit OTP. Email delivery supports Amazon SES SMTP, Brevo SMTP, or the Brevo transactional email API. Mobile OTP is sent through the configured SMS gateway API (the repository currently includes an IndiaHost adapter) when `AUTH_REQUIRE_MOBILE_VERIFICATION=true`; production routing must use the applicable DLT-registered entity/header/content-template setup.
- The `/testotp` SMS test page is loopback-only in development and admin-only in production. Production sends can target any valid Indian mobile number and require `INDIAHOST_OTP_TEST_PAGE_ENABLED=true`.
- AWS resources are provisioned separately from application code. The test-only Elaryn 2.0 Amazon Lex V2 + Lambda fulfillment stack is configured in `us-east-1`; local development has a verified identity with scoped `lex:RecognizeText` access, while the deployed website runtime still needs its own verified IAM identity before the chat widget can connect. See `docs/chatbot/elaryn-2-implementation.md`.
- Razorpay Standard Checkout is implemented in Payments Test Mode only. Confirmations require server-side payment verification; live keys are rejected and no real-money flow is implemented.
- The contact form validates fields but does not deliver messages. Elaryn 2.0 is on `feature/elaryn-2-chatbot` and draft PR #31. Lex V2 (`us-east-1`) handles NLU and slot collection; the `HotelElara-Elaryn2-Fulfillment` Python 3.12 Lambda performs read-only fulfillment from the existing DynamoDB table in `ap-south-1`. Express is the same-origin security gateway and Lex runtime caller, not the fulfillment handler. Test alias `Elaryn2Test` (`FIVJNMT9RP`) points to published bot version 8. The Lambda code now supports date follow-ups after room discovery, India day-first dates (`DD/MM/YYYY`), ISO dates, and relative dates in `Asia/Kolkata`; it must be deployed to the Lambda function before those new behaviors are live. The existing Lambda role has read-only Query access and the live room query is verified. Local Express development has scoped Lex access; the deployed hosting runtime still needs its own AWS credentials and scoped `lex:RecognizeText` permission. PR #31 remains draft; see `docs/chatbot/elaryn-2-implementation.md`.

## Local setup

Prerequisites: Node.js 20+ and npm. From the repository root in PowerShell:

```powershell
npm install
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

Set `DATA_STORE=memory` for local work without AWS and set a random `AUTH_HMAC_SECRET` of at least 32 bytes. Configure SMTP to exercise email OTP. Start the app:

```powershell
npm run dev
```

The client uses `http://localhost:5173`; the API listens on `http://localhost:5000`. The memory repository starts with three sample rooms and loses its data on restart. Do not use it in production.

Razorpay credentials are optional for local startup, but checkout returns a configuration error until the Test Mode key ID and API secret are set. Use `PAYMENT_MODE=test`, an `RAZORPAY_KEY_ID` beginning with `rzp_test_`, and `RAZORPAY_KEY_SECRET`. `RAZORPAY_WEBHOOK_SECRET` is optional and only needed if you configure Razorpay webhooks; checkout callbacks are verified directly with Razorpay either way. `PAYMENT_HOLD_MINUTES` defaults to 15. Room rates must be explicitly stored in INR; rooms with USD or missing currency are rejected rather than converted using an exchange rate. Never use live credentials or add payment secrets to client/Vite variables. See [Razorpay Test Mode setup](./docs/aws/setup.md#razorpay-payments-test-mode).

To use `/testotp` or `/test-email-otp` locally, set `NODE_ENV=development` and `DATA_STORE=dynamodb` in `server\.env`, with AWS access configured. Both pages are enabled by default and restricted to loopback requests; set `INDIAHOST_OTP_TEST_PAGE_ENABLED=false` to disable them. SMS delivery also requires IndiaHost credentials.

Useful commands:

```powershell
npm run test
npm run build
npm run lint
npm run format:check
npm run dev:server
npm run dev:client
npm start
npm run preview
```

Backend tests use Node's built-in test runner; client tests use Vitest. ESLint checks both
the client and server, and Prettier defines the formatting standard. Run `npm run format`
to format supported files before committing. Pull requests are validated by the GitHub
Actions `CI` status check, which installs dependencies, runs tests, builds the client,
and lints both packages.

### Email delivery: Amazon SES and Brevo

Email OTP and supported transactional notifications use one selected server-side provider: Amazon SES SMTP (default), Brevo SMTP, or Brevo's transactional email API. Guest registration verifies the primary email with an OTP, and guest sign-in defaults to email OTP while retaining password sign-in as an alternative. SES SMTP credentials must be generated separately in AWS, are server-side secrets, and must not be confused with AWS access keys. Set `EMAIL_PROVIDER=ses`, `SMTP_HOST=email-smtp.ap-south-1.amazonaws.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM=no-reply@hotelelara.xyz`, and `SMTP_FROM_NAME=Hotel Elara` to use SES.

- Verify the `hotelelara.xyz` SES domain identity and DKIM records in `ap-south-1`.
- Configure and verify the custom MAIL FROM domain, such as `mail.hotelelara.xyz`, in SES.
- Request production access before sending outside the SES sandbox.
- SES can accept a message while delivery to an inbox remains unconfirmed; application success means Nodemailer reports the recipient as accepted.
- Mobile OTP is a separate SMS API flow. The current adapter is IndiaHost; configure an approved DLT header and content template through the SMS provider. Do not assume provider DLT compliance without verifying its registration and routing details.

## Environment variables

Use the checked-in sample files as the source of truth:

- [server/.env.example](./server/.env.example)
- [client/.env.example](./client/.env.example)

The client only receives `VITE_API_BASE_URL`, `VITE_APP_NAME`, the development-only `VITE_USE_FIXTURES` flag, and public S3 asset selection (`VITE_USE_S3_ASSETS`, `VITE_S3_PUBLIC_ASSET_VERSION`). Never put AWS, SMTP/SMS, Razorpay, bootstrap, password, or authentication secrets in a Vite variable.

The server reads:

| Variable | Purpose |
|---|---|
| `PORT`, `NODE_ENV` | HTTP port and runtime mode |
| `CLIENT_ORIGINS` | Comma-separated exact browser origins allowed by CORS and unsafe-request origin checks |
| `DATA_STORE` | `memory` for local work, `dynamodb` for production |
| `AWS_REGION` | AWS SDK region; credentials come from the standard AWS credential provider chain or IAM role |
| `DYNAMODB_TABLE_NAME` | Existing single-table name; CloudFormation template creates `hotel-elara-main` |
| `DYNAMODB_ROOMS_INDEX`, `DYNAMODB_GUEST_BOOKINGS_INDEX`, `DYNAMODB_ADMIN_BOOKINGS_INDEX`, `DYNAMODB_PAYMENT_ORDERS_INDEX` | Index names; template creates `GSI1`, `GSI2`, and payment-order `GSI3` |
| `AUTH_HMAC_SECRET` | Server-only secret used to HMAC OTP values; at least 32 bytes |
| `AUTH_SESSION_TTL_SECONDS`, `AUTH_OTP_TTL_SECONDS`, `AUTH_OTP_MAX_ATTEMPTS`, `AUTH_OTP_RESEND_COOLDOWN_SECONDS` | Session and OTP limits; OTP expiry defaults to 300 seconds and resend cooldown to 180 seconds |
| `AUTH_REQUIRE_MOBILE_VERIFICATION`, `AUTH_LOGIN_MAX_ATTEMPTS`, `AUTH_LOGIN_LOCKOUT_SECONDS` | Optional mobile verification requirement and progressive login lockout policy; registration always requires email OTP |
| `ARGON2_MEMORY_COST_KIB`, `ARGON2_TIME_COST`, `ARGON2_PARALLELISM` | Argon2id parameters |
| `ADMIN_BOOTSTRAP_TOKEN` | One-time, server-only token for initial admin provisioning |
| `PAYMENT_MODE` | Must be `test`; live mode is rejected |
| `RAZORPAY_KEY_ID` | Public Razorpay key ID, required prefix `rzp_test_`; returned to the browser only for Checkout |
| `RAZORPAY_KEY_SECRET` | Server-only Razorpay Test Mode API secret; never exposed to the browser |
| `RAZORPAY_WEBHOOK_SECRET` | Optional server-only secret; required only when enabling Razorpay webhooks |
| `PAYMENT_HOLD_MINUTES` | Pending room hold duration (default 15; maximum 60) |
| `EMAIL_PROVIDER` | Active email provider: `ses` (default), `brevo-smtp`, or `brevo-api`; legacy `SMTP_PROVIDER` is still supported |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Amazon SES SMTP settings |
| `BREVO_SMTP_HOST`, `BREVO_SMTP_PORT`, `BREVO_SMTP_SECURE`, `BREVO_SMTP_USER`, `BREVO_SMTP_KEY` | Brevo SMTP settings for `EMAIL_PROVIDER=brevo-smtp`; use the SMTP key |
| `BREVO_API_KEY` | Brevo transactional email API key for `EMAIL_PROVIDER=brevo-api` |
| `SMTP_FROM`, `SMTP_FROM_NAME`, `CONTACT_EMAIL`, `EMAIL_ENABLED` | Shared sender identity, contact-form recipient, and email-delivery switch |
| `INDIAHOST_OTP_API_URL`, `INDIAHOST_OTP_USERNAME`, `INDIAHOST_OTP_KEY`, `INDIAHOST_OTP_TIMEOUT_SECONDS` | Server-only IndiaHost SMS OTP configuration; delivery activates when username and key are set |
| `INDIAHOST_OTP_TEST_PAGE_ENABLED` | Enables `/testotp` and `/test-email-otp`; defaults to `true`, and `false` disables both |
| `S3_BUCKET_NAME`, `S3_UPLOAD_MAX_BYTES` | Existing private S3 bucket and room-image upload cap |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_PROFILE_PHOTO_UPLOAD_PRESET` | Server-only Cloudinary credentials and signed upload preset for authenticated profile photos |
| `S3_PUBLIC_ASSET_PREFIX`, `S3_PUBLIC_ASSET_VERSION`, `S3_PRESIGNED_URL_TTL_SECONDS` | Public-object prefix/version and short-lived read URL limit |

An environment variable is configuration only; it does not prove that the AWS resource or external delivery provider exists.

When `NODE_ENV=production`, the API fails at startup if DynamoDB region/table, exact HTTPS `CLIENT_ORIGINS`, a 32-byte `AUTH_HMAC_SECRET`, the selected provider's credentials, sender, `S3_BUCKET_NAME`, or the three Cloudinary credentials is missing or invalid. When email is disabled, the selected provider's credentials may be empty. This checks configuration only; it does not verify AWS access, Cloudinary access, email delivery, or deployed resources.

## Vercel deployment

The root [vercel.json](./vercel.json) deploys the `client` Vite service and `server` Express service together in one Vercel project. Requests to `/api/*` go to the API; all other paths go to the client. The browser reads its API URL from `VITE_API_BASE_URL`; set it to `/api` in Vercel so requests use the same domain. No service bindings are needed.

Set the custom domain `hotelelara.xyz` under the Vercel project's **Settings > Domains**, then configure the DNS records Vercel shows for the apex domain. Add Vercel environment variables at the project level; they are shared with both services. For the Production environment, set `CLIENT_ORIGINS=https://hotelelara.xyz` exactly. If `www.hotelelara.xyz` is also assigned to the project and will serve the app, include `https://www.hotelelara.xyz` as another comma-separated origin.

Set `VITE_API_BASE_URL=/api` in Vercel project environment variables for Production (and Preview if used). Vite embeds this value at build time, so redeploy after changing it. Never set it to `http://localhost:5000/api` in Vercel. Configure the backend's production variables at the same project level: `DATA_STORE=dynamodb`, `AWS_REGION`, `DYNAMODB_TABLE_NAME`, a 32-byte-or-longer `AUTH_HMAC_SECRET`, `SMTP_FROM`, `SMTP_FROM_NAME`, `EMAIL_ENABLED=true`, `EMAIL_PROVIDER`, the selected provider's credentials, and `S3_BUCKET_NAME`. For SES, use `EMAIL_PROVIDER=ses` with `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and `SMTP_PASS`. To use Brevo's API, set `EMAIL_PROVIDER=brevo-api` and `BREVO_API_KEY`. Alternatively, Brevo SMTP uses `EMAIL_PROVIDER=brevo-smtp` with `BREVO_SMTP_HOST=smtp-relay.brevo.com`, `BREVO_SMTP_PORT=587`, `BREVO_SMTP_SECURE=false`, `BREVO_SMTP_USER`, and `BREVO_SMTP_KEY`. Set the sender verified with that provider. To enable payments, set only Razorpay Test Mode values and configure the Test Mode webhook at `https://hotelelara.xyz/api/webhooks/razorpay` for `payment.captured` and `payment.failed`. The API uses the AWS SDK credential provider chain, so configure Vercel-compatible AWS credentials or federation with least-privilege access to the table and bucket. Keep credentials and other secrets in Vercel's encrypted environment-variable settings, never in `VITE_*` variables.

The production `/testotp` and `/test-email-otp` pages are enabled by default and require an administrator session plus `DATA_STORE=dynamodb`. Set `INDIAHOST_OTP_TEST_PAGE_ENABLED=false` to disable both. SMS delivery additionally requires the IndiaHost settings above. Both pages use IP and destination rate limits; test only addresses and numbers you control or have permission to use. OTP challenge records use the existing DynamoDB table and its `ttl` cleanup setting; no separate table is needed.

## AWS setup

1. Select an AWS account and region, authenticate locally with AWS SSO/CLI, and ensure the deployment identity can create DynamoDB and S3 resources.
2. Deploy [docs/aws/dynamodb-s3.yml](./docs/aws/dynamodb-s3.yml):

   ```powershell
   aws cloudformation deploy --template-file docs/aws/dynamodb-s3.yml --stack-name hotel-elara-data --region $env:AWS_REGION
   aws cloudformation describe-stacks --stack-name hotel-elara-data --region $env:AWS_REGION --query "Stacks[0].Outputs"
   ```

3. Configure `DYNAMODB_TABLE_NAME=hotel-elara-main`, the S3 output as `S3_BUCKET_NAME`, `AWS_REGION`, and `DATA_STORE=dynamodb` on the API server.
4. Give the API runtime role least-privilege access to the named table and its indexes for `GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `BatchGetItem`, `Query`, and `TransactWriteItems`. Attach the S3 policy from the `S3AssetAccessPolicyArn` stack output; it limits access to room and public asset object prefixes.
5. Configure the email provider and secure auth secrets on the server. Follow [AWS and delivery setup](./docs/aws/setup.md) for DLT requirements and account migration.
6. Configure `CLIENT_ORIGINS` with the exact deployed frontend origin. Never use `*` with credentialed requests.

No AWS resources are created or verified as part of application code changes. Existing identity-service resources are not deleted.

## Architecture, data, and migration

React communicates with Express through `/api`; only backend repositories access DynamoDB. Auth uses Argon2id password hashes, HMAC OTP hashes, opaque random session tokens stored only as SHA-256 hashes, HTTP-only cookies, and database-backed GUEST/ADMIN roles. Unsafe requests require an allowed origin and session-bound CSRF token. Details are in:

- [Architecture](./docs/architecture/overview.md)
- [DynamoDB schema and access patterns](./docs/database/schema.md)
- [API endpoints](./docs/api/endpoints.md)
- [AWS and delivery setup](./docs/aws/setup.md)
- [S3 asset storage rollout, migration, and rollback](./docs/aws/s3-asset-storage-setup.md)
- [Cloudinary profile photo setup and deployment](./docs/cloudinary-profile-photos.md)

The table's primary key is unchanged. User, contact uniqueness, OTP, session, payment-order, and bootstrap records use additional item key patterns in that same table; `GSI3` supports payment-order lookup. Existing accounts can be imported with the old subject preserved as `userId`, requiring fresh password reset and verification; historical bookings are not rewritten or deleted. See the [safe migration instructions](./docs/aws/setup.md#existing-accounts-and-bookings).

Bookings snapshot the nightly price and guest/room details. A DynamoDB transaction creates a pending booking and holds every occupied room-night; the booking becomes confirmed only after the server verifies a captured Test Mode payment and atomically activates the hold. Check-in is a future UTC date, checkout is exclusive, and stays are limited to 98 nights so a transaction remains within DynamoDB's 100-action limit. Expired holds are released synchronously by application requests rather than depending on DynamoDB TTL.

## Security and operations

- Public registration creates GUEST accounts only. Initial admin promotion requires a strong one-time server token, a verified active user, and a conditional DynamoDB bootstrap marker; later role changes use a CSRF-protected admin endpoint and cannot change the actor's own role.
- Password reset and role changes invalidate prior sessions through the user's `authVersion`.
- OTP expiry, session expiry, attempt limits, and revocation are checked in application code. DynamoDB TTL is cleanup assistance only.
- Guest booking reads and cancellation preserve existing owner IDs; imported accounts retain the previous subject as internal `userId`.
- Payment orders use Razorpay Payments Test Mode only. The backend verifies Checkout HMACs, fetches payment state from Razorpay, checks the stored amount/currency/order, and deduplicates signed webhooks. Missing Test Mode credentials fail checkout; they never confirm a booking.
- Room images are validated by size, MIME type, and file signature, then stored in private S3. Website media can be synced into versioned S3 keys and enabled through Vite configuration. Browsers receive expiring read URLs, not AWS credentials.

## Known limitations

- DynamoDB/S3 and SMTP require external configuration and have not been integration-tested against live resources.
- Mobile OTP delivery uses IndiaHost's documented API and requires valid provider credentials and available balance. Live delivery must be confirmed separately in production.
- Razorpay API calls and webhooks require separately configured Test Mode credentials and the payment-order `GSI3`; no live transaction or settlement path exists.
- In-process observability metrics (`server/src/observability/metric-registry.js`) and grouped errors (`ErrorAggregator`) are runtime-local and reset on serverless or Node.js instance restarts; structured JSON logs (`http.request`, `metric.recorded`, `error.aggregated`, `alert.triggered`) are emitted for external log-based monitoring.
- Importing profile data does not migrate passwords. Users must reset passwords and reverify contact details.
- The development room seed is not production inventory. Import real room records into DynamoDB before enabling production traffic.


## Complete project documentation

The complete academic report and consolidated engineering documentation are maintained in one Markdown file:

- [Hotel Elara — Full Project Documentation](./docs/HOTEL-ELARA-FULL-DOCUMENTATION.md)

It includes the BCA report, full technology stack, SES email delivery, Brevo API/SMTP, SMS OTP API and DLT deployment requirements, architecture, database, API, AWS setup, chatbot implementation notes, operations, testing and appendices. Add actual team details, screenshots, measured LOC/KLOC, test evidence and signatures before college submission.
