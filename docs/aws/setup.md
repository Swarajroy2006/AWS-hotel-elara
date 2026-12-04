# AWS and delivery setup

## DynamoDB and S3

The repository includes [dynamodb-s3.yml](./dynamodb-s3.yml). It creates the existing single-table layout (`hotel-elara-main`, `PK`/`SK`, `GSI1`, `GSI2`), enables server-side encryption, point-in-time recovery, and TTL cleanup on the numeric `ttl` attribute, and creates a private S3 room-image bucket. Auth entities are additional item types in this same table; no new table, key schema, or index is required.

Deploy or update the data stack with the AWS CLI:

```powershell
aws cloudformation deploy --template-file docs/aws/dynamodb-s3.yml --stack-name hotel-elara-data --region $env:AWS_REGION
aws cloudformation describe-stacks --stack-name hotel-elara-data --region $env:AWS_REGION --query "Stacks[0].Outputs"
```

Set the returned bucket name in `S3_BUCKET_NAME`, plus `DYNAMODB_TABLE_NAME=hotel-elara-main`, `AWS_REGION`, and `DATA_STORE=dynamodb`. The template provisions data resources only, not a compute role or IAM identity.

Run the API on a least-privilege role:

- DynamoDB table and indexes: `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `BatchGetItem`, `Query`, and `TransactWriteItems`.
- `arn:aws:s3:::<bucket>/room-images/*`: `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject`.

Use AWS IAM roles in hosted environments and an AWS SSO/default credential chain locally. Never copy credentials into source or a Vite environment variable.

## Authentication configuration

Create a strong random `AUTH_HMAC_SECRET` (at least 32 bytes) and `ADMIN_BOOTSTRAP_TOKEN` (at least 32 bytes) on the API server. Keep both out of source control and frontend variables. After SMTP is configured, provision a verified, active guest account, then send the one-time token to `POST /api/auth/bootstrap-admin` with that account's email. The database conditionally permits only the first promotion. Remove the bootstrap token from the runtime environment after provisioning. The initial administrator can promote/demote other accounts through the CSRF-protected `PATCH /api/admin/users/:userId/role` endpoint; self-role changes are denied, promotions require a verified active account with a password, and role changes revoke the target's existing sessions.

Configure these server-only SMTP variables for Nodemailer:

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`
- `SMTP_USER`, `SMTP_PASS`
- `SMTP_FROM`, `SMTP_FROM_NAME`

Use a provider account authorized to send from `SMTP_FROM`. Email delivery is not considered successful unless Nodemailer reports an accepted recipient. Keep credentials in the deployment secret manager or server environment.

## DLT mobile delivery

Live mobile delivery remains pending until the chosen Indian DLT provider's official integration guide and credentials are available. Configure `SMS_API_BASE_URL`, `SMS_API_KEY`, `SMS_SENDER_ID`, `SMS_ENTITY_ID`, and `SMS_TEMPLATE_ID` only after confirming the approved sender, entity ID, template ID, exact request schema, authentication method, response/error format, idempotency/retry policy, and timeout requirements. The current provider-independent adapter intentionally does not invent an HTTP request or claim that SMS was sent.

Set `SMS_ENABLED=true` only after a provider adapter is implemented against that documentation and delivery/error behavior is tested with the provider's sandbox. The application-side adapter contract requires an abortable `sendOtp` operation that returns `{ accepted: true, reference: "<provider request reference>" }` only after the provider confirms acceptance. It applies a 10-second timeout, maps provider throttling, and stores the safe request reference on the challenge. Automatic retries are intentionally disabled until the provider documents idempotency; retrying a non-idempotent send could deliver duplicate OTPs.

## Existing accounts and bookings

Export only permitted profile fields from the existing identity source into an operator-controlled JSON file. Run `node scripts/import-user-profiles.js <path-to-export.json>` from the `server` directory with `DATA_STORE=dynamodb` and the API's IAM role available. The file must contain records with `sub`, `email`, and optional `firstName`, `lastName`, `phoneNumber`. The importer preserves `sub` as `userId`, sets the account to `PASSWORD_RESET_REQUIRED`, clears verification, assigns `GUEST`, and does not import password material or change bookings. Users must reset passwords and reverify; conflicting profiles stop the import for operator review. After the first admin is provisioned, the trusted administrator can promote eligible migrated staff accounts through the protected role endpoint. Keep the export secure and delete it according to your data-retention policy after reconciliation.

## S3 image handling

The API accepts one room image at a time through `POST /api/admin/rooms/:roomId/images` as multipart field `image`. Allowed MIME types are JPEG, PNG, and WebP; the server checks file signatures and enforces `S3_UPLOAD_MAX_BYTES` (default 5 MiB). The API stores only S3 keys and metadata in the room record, and returns short-lived presigned read URLs. It does not expose AWS credentials or public bucket access.

If an S3 upload succeeds but DynamoDB metadata fails, the API attempts to delete the orphaned object. If cleanup also fails, it reports an explicit error and logs safe metadata for operator cleanup.

## Deployment checks

- Use HTTPS and set `NODE_ENV=production`.
- Set `DATA_STORE=dynamodb`; production refuses the memory repository.
- API startup fails with the names of missing or invalid required settings: DynamoDB region/table, exact HTTPS `CLIENT_ORIGINS`, a 32-byte `AUTH_HMAC_SECRET`, SMTP host/from, and `S3_BUCKET_NAME`. SMTP username and password must either both be set or both be empty for unauthenticated relay.
- Set the runtime IAM role and ensure it can access the configured DynamoDB table and S3 bucket; startup validation does not test AWS connectivity or permissions.
- Keep sessions/OTP expiry checks in application code; DynamoDB TTL is eventual cleanup only.
- Validate DynamoDB transactions and S3 image handling in a non-production AWS environment.
- Never delete any pre-existing identity-service resources as part of this application migration. Resource deletion requires separate explicit approval.
