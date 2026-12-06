# AWS and delivery setup

## DynamoDB and S3

The repository includes [dynamodb-s3.yml](./dynamodb-s3.yml). It creates the single-table layout (`hotel-elara-main`, `PK`/`SK`, and `GSI1`–`GSI3`), enables server-side encryption, point-in-time recovery, and TTL cleanup on the numeric `ttl` attribute, and maintains the existing private S3 bucket for room and public website assets. The bucket has public access blocked, bucket-owner-enforced ownership, SSE-S3, versioning, HTTPS-only access, and retention protections. Razorpay order lookup uses `GSI3`; update the existing stack before enabling payment webhooks.

Deploy or update the data stack with the AWS CLI:

```powershell
aws cloudformation deploy --template-file docs/aws/dynamodb-s3.yml --stack-name hotel-elara-data --region $env:AWS_REGION
aws cloudformation describe-stacks --stack-name hotel-elara-data --region $env:AWS_REGION --query "Stacks[0].Outputs"
```

Set the returned bucket name in `S3_BUCKET_NAME`, plus `DYNAMODB_TABLE_NAME=hotel-elara-main`, `AWS_REGION`, and `DATA_STORE=dynamodb`. The template provisions data resources and outputs a scoped S3 managed policy ARN, but does not create or attach a compute role or IAM identity.

Run the API on a least-privilege role:

- DynamoDB table and indexes: `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `BatchGetItem`, `Query` (including `GSI3`), and `TransactWriteItems`.
- Attach the stack's `S3AssetAccessPolicyArn` to the API runtime identity. It grants `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` only for `room-images/*`, and `s3:PutObject`/`s3:GetObject` only for `public/*`. It does not grant bucket listing, ACLs, bucket-policy changes, or private-prefix access.

Use AWS IAM roles in hosted environments and an AWS SSO/default credential chain locally. Never copy credentials into source or a Vite environment variable.

## Authentication configuration

Create a strong random `AUTH_HMAC_SECRET` (at least 32 bytes) and `ADMIN_BOOTSTRAP_TOKEN` (at least 32 bytes) on the API server. Keep both out of source control and frontend variables. After email delivery is configured, provision a verified, active guest account, then send the one-time token to `POST /api/auth/bootstrap-admin` with that account's email. The database conditionally permits only the first promotion. Remove the bootstrap token from the runtime environment after provisioning. The initial administrator can promote/demote other accounts through the CSRF-protected `PATCH /api/admin/users/:userId/role` endpoint; self-role changes are denied, promotions require a verified active account with a password, and role changes revoke the target's existing sessions.

Configure these server-only email variables. `EMAIL_PROVIDER` selects `ses` (the default), `brevo-smtp`, or `brevo-api`. The legacy `SMTP_PROVIDER` setting remains supported; its `brevo` value selects `brevo-smtp`.

- Shared: `EMAIL_PROVIDER`, `SMTP_FROM`, `SMTP_FROM_NAME`
- Amazon SES (`EMAIL_PROVIDER=ses`): `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`
- Brevo SMTP (`EMAIL_PROVIDER=brevo-smtp`): `BREVO_SMTP_HOST`, `BREVO_SMTP_PORT`, `BREVO_SMTP_SECURE`, `BREVO_SMTP_USER`, `BREVO_SMTP_KEY`
- Brevo API (`EMAIL_PROVIDER=brevo-api`): `BREVO_API_KEY`

Use a provider account authorized to send from `SMTP_FROM`. Email delivery is not considered successful unless Nodemailer reports an accepted recipient. Keep credentials in the deployment secret manager or server environment.

For Amazon SES:

- Generate SES SMTP credentials and use the regional endpoint `email-smtp.<region>.amazonaws.com`.
- For SES Mail Manager credentials, use the endpoint, port, and raw username/password from the downloaded credentials file; wait for its ingress endpoint to become active.
- Use port `587` with `SMTP_SECURE=false` for STARTTLS. SES Mail Manager requires STARTTLS and supports ports `25` or `587`; this app's SES Mail Manager setup uses `587`. Standard SMTP endpoints can also use port `465` with `SMTP_SECURE=true` for implicit TLS.
- Set `SMTP_USER` and `SMTP_PASS` to the SES SMTP credentials, not AWS access keys.

For Brevo SMTP, use `smtp-relay.brevo.com`, port `587`, and `BREVO_SMTP_SECURE=false`. Set `BREVO_SMTP_USER` to the SMTP login shown in Brevo and `BREVO_SMTP_KEY` to the SMTP key. For Brevo API, create a Brevo API key and set it as `BREVO_API_KEY`; it is sent only to Brevo's HTTPS transactional email endpoint. Do not use a Brevo API key as an SMTP password. Verify the `SMTP_FROM` sender or domain in Brevo.

Restart the API after changing the provider or credentials.

Never commit `.env`, and never expose these values in logs or `VITE_*` variables.

With SES Mail Manager, confirm the ingress endpoint's rule set and IAM role permit the intended outbound `Send to internet` action. A successful SMTP authentication or HTTP 200 from the OTP API does not prove that the message reached an inbox. Enable Mail Manager ingress and rule-set application logs to trace accepted messages and downstream actions; those logs can contain sender and recipient addresses, so redact them before sharing.

See AWS's [Mail Manager SMTP credential setup](https://docs.aws.amazon.com/ses/latest/dg/smtp-credentials-mail-manager.html) and [Mail Manager logging guide](https://docs.aws.amazon.com/ses/latest/dg/eb-logging.html).

## Razorpay Payments Test Mode

The application uses Razorpay Standard Checkout and the official Node.js SDK in Test Mode only. Configure these values on the API server (local `.env` or the deployment secret manager):

- `PAYMENT_MODE=test`
- `RAZORPAY_KEY_ID=rzp_test_...`
- `RAZORPAY_KEY_SECRET=<Test Mode API secret>`
- `RAZORPAY_WEBHOOK_SECRET=<Test Mode webhook secret>` (optional; only for webhooks)
- `PAYMENT_HOLD_MINUTES=15` (values above 60 are rejected)

Generate the API key pair from the Razorpay Dashboard while Test Mode is selected. The key ID and API secret are required for Checkout. A webhook is optional: Checkout callbacks are independently verified by the server, while webhooks add asynchronous reconciliation. If you configure a Test Mode webhook at `https://<your-api-origin>/api/webhooks/razorpay`, subscribe to `payment.captured` and `payment.failed`, then copy its separate webhook secret into `RAZORPAY_WEBHOOK_SECRET`. Without that value, the webhook endpoint will reject webhook requests, but Checkout can still work. Never set `PAYMENT_MODE=live`, use an `rzp_live_` key, or put either secret in a Vite variable. The API rejects non-test mode and non-test key IDs at startup; missing Test Mode API credentials leave checkout disabled with an explicit server response.

The client sends the server-created order to Standard Checkout and returns its callback fields for HMAC verification. The server independently fetches the payment and confirms only captured payments matching the stored order, INR amount, and booking. Signed webhooks provide asynchronous reconciliation and are deduplicated. A pending booking holds its nights for 15 minutes by default. Application requests release expired holds synchronously; DynamoDB TTL is not used to make rooms available. This showcase cannot process a live charge, settlement, or real-money transaction.

## IndiaHost mobile OTP delivery

The API sends mobile OTPs server-side to IndiaHost's `https://otp.indiahost.org/send_otp.php` endpoint using HTTPS GET query parameters `mobile`, `otp`, `user`, and `key`, built with `URL` and `URLSearchParams`. The `mobile` field includes the `+91` country code followed by the 10-digit number, and the OTP is converted to an integer before encoding. IndiaHost documents plain-text responses and JSON-encoded strings; delivery is accepted only when the decoded response is `SUCCESS` and the HTTP status is successful. Since GET URLs contain credentials and OTP data, never log or expose the full request URL or query string. Keep `INDIAHOST_OTP_USERNAME` and `INDIAHOST_OTP_KEY` in the API server's secret configuration; never put them in the client environment or source control. SMS delivery activates only when both values are present.

Configure `INDIAHOST_OTP_API_URL` (HTTPS endpoint), `INDIAHOST_OTP_USERNAME`, `INDIAHOST_OTP_KEY`, and `INDIAHOST_OTP_TIMEOUT_SECONDS` on the server. The default timeout is 10 seconds. OTP values are generated and HMAC-stored on the server, expire after 300 seconds by default, and cannot be requested again for 180 seconds by default. Change these through `AUTH_OTP_TTL_SECONDS` and `AUTH_OTP_RESEND_COOLDOWN_SECONDS` if required. Automatic retries are disabled to avoid sending duplicate codes. IndiaHost's documented success response does not include a provider request ID, so no provider reference is stored for these sends.

The API writes structured provider diagnostics to the server logs: configured provider hostname, HTTP status, response content type, response byte length, classified response/network category, and request duration. The logs exclude credentials, OTPs, phone numbers, request/response bodies, and SMTP data. In Vercel, inspect the server function logs for the `IndiaHost OTP provider request` event. A `200` with `empty_response` or `unexpected_response` means the request reached an HTTP endpoint but did not return the documented response; a null status with `dns_failure`, `tls_failure`, `network_failure`, or `timeout` points to a connection-stage failure. For `/testotp`, these HTTP 200 outcomes are shown as unconfirmed: the challenge remains available so a code that actually arrived can still be verified, but the site does not claim delivery. No failure category is treated as delivery success.

`/testotp` exercises real SMS delivery and verification. It is enabled by default; set `INDIAHOST_OTP_TEST_PAGE_ENABLED=false` to disable it. In development, it is restricted to loopback requests. In production, set `NODE_ENV=production` and `DATA_STORE=dynamodb`; the page and API require an authenticated administrator, but the destination does not need to be verified on the admin account. Both modes retain IP, per-number resend, and verification-attempt limits. Only use numbers you control or have permission to test. Test codes expire after five minutes, resend is available every minute, and resends during the first three minutes reuse the same code. The existing DynamoDB table stores an HMAC for verification and an encrypted copy only for same-code resends, then removes expired challenges through its `ttl` setting; no separate table is needed.

`/test-email-otp` exercises real email delivery and verification through the selected provider. It shares the `INDIAHOST_OTP_TEST_PAGE_ENABLED` setting with `/testotp` and is enabled by default; set the flag to `false` to disable both pages. In development, it is restricted to loopback requests. In production, set `NODE_ENV=production` and `DATA_STORE=dynamodb`; the page and API require an authenticated administrator. The destination does not need to match an account. Sends are rate-limited per IP and address; only use inboxes you control or have permission to test. Test codes expire after five minutes, resend is available every minute, and resends during the first three minutes reuse the same code. Provider acceptance means the message was accepted for delivery, not that it reached the inbox; check spam and provider delivery logs if necessary. Test challenges share the existing DynamoDB table and are stored as an HMAC plus an encrypted copy only for same-code resends.

## Existing accounts and bookings

Export only permitted profile fields from the existing identity source into an operator-controlled JSON file. Run `node scripts/import-user-profiles.js <path-to-export.json>` from the `server` directory with `DATA_STORE=dynamodb` and the API's IAM role available. The file must contain records with `sub`, `email`, and optional `firstName`, `lastName`, `phoneNumber`. The importer preserves `sub` as `userId`, sets the account to `PASSWORD_RESET_REQUIRED`, clears verification, assigns `GUEST`, and does not import password material or change bookings. Users must reset passwords and reverify; conflicting profiles stop the import for operator review. After the first admin is provisioned, the trusted administrator can promote eligible migrated staff accounts through the protected role endpoint. Keep the export secure and delete it according to your data-retention policy after reconciliation.

## S3 image handling

The API accepts one room image at a time through `POST /api/admin/rooms/:roomId/images` as multipart field `image`. Allowed MIME types are JPEG, PNG, WebP, and AVIF; the server checks file signatures and enforces `S3_UPLOAD_MAX_BYTES` (default 5 MiB). The API stores canonical S3 keys and asset metadata in the room record, and returns short-lived presigned read URLs. Public website images can be synced from `client/src/assets/images` with `npm run assets:sync --prefix server`; the Vite switch remains off until the corresponding S3 version is uploaded. See [S3 asset storage setup](./s3-asset-storage-setup.md) for rollout, IAM, migration, and rollback steps. The API does not expose AWS credentials or public bucket access.

If an S3 upload succeeds but DynamoDB metadata fails, the API attempts to delete the orphaned object. If cleanup also fails, it reports an explicit error and logs safe metadata for operator cleanup.

## Deployment checks

- Use HTTPS and set `NODE_ENV=production`.
- Set `DATA_STORE=dynamodb`; production refuses the memory repository.
- Set `PAYMENT_MODE=test` and configure only Razorpay Test Mode credentials if checkout is enabled. Missing credentials do not confirm bookings.
- API startup fails with the names of missing or invalid required settings: DynamoDB region/table, exact HTTPS `CLIENT_ORIGINS`, a 32-byte `AUTH_HMAC_SECRET`, the selected email provider's credentials and sender, and `S3_BUCKET_NAME`. When email is disabled, the selected provider's credentials may be empty. SMTP username/password credentials must never be set individually.
- Configure AWS credentials for the hosting runtime through its supported identity federation or credential provider chain. On Vercel, do not assume an EC2-style IAM role is attached; use least-privilege credentials with access only to the configured DynamoDB table and S3 bucket. Startup validation does not test AWS connectivity or permissions.
- Keep sessions/OTP expiry checks in application code; DynamoDB TTL is eventual cleanup only.
- Validate DynamoDB transactions and S3 image handling in a non-production AWS environment.
- Never delete any pre-existing identity-service resources as part of this application migration. Resource deletion requires separate explicit approval.
