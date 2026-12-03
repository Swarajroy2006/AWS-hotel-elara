# Hotel Elara

Hotel Elara is a React/Vite hotel website and Express API. Room discovery and reservation flows use the API; local development can run on a seeded in-memory repository, while production storage is configured for DynamoDB. Guest/admin authentication uses Cognito when configured, and room photographs use a private S3 bucket when configured.

## Status and boundaries

- The existing public hotel pages and visual system are preserved.
- Local room search, date availability, booking rules, guest/admin interfaces, and API routes are implemented.
- `DATA_STORE=memory` is for development and tests only. It starts with three sample rooms and loses bookings when restarted.
- DynamoDB, Cognito, and S3 clients are implemented but are **not connected to any verified AWS resources in this repository/environment**. Cloud features stay unavailable until configured.
- The contact form currently validates fields but does not deliver messages. Payments are not implemented.
- The chatbot is not part of this phase.

## Local setup

Prerequisites: Node.js 20+ and npm. From the repository root in PowerShell:

```powershell
npm install
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
npm run dev
```

The client uses `http://localhost:5173`; the API listens on `http://localhost:5000`. The default server mode is `memory`, so the public room catalog and booking engine can be exercised without AWS. Do not use this mode in production.

Useful commands:

```powershell
npm run test
npm run build
npm run dev:server
npm run dev:client
npm start
npm run preview
```

The current tests use Node's built-in test runner. There is no configured lint script.

## Environment variables

Use the checked-in sample files as the source of truth:

- [server/.env.example](./server/.env.example)
- [client/.env.example](./client/.env.example)

The client only receives `VITE_API_BASE_URL`, `VITE_APP_NAME`, and the development-only `VITE_USE_FIXTURES` flag. Never add AWS credentials, Cognito secrets, or other private values to Vite variables.

The server reads:

| Variable | Purpose |
|---|---|
| `PORT`, `NODE_ENV` | HTTP port and runtime mode |
| `CLIENT_ORIGINS` | Comma-separated exact browser origins allowed by CORS |
| `DATA_STORE` | `memory` for local work, `dynamodb` for production/cloud storage |
| `AWS_REGION` | AWS SDK region; credentials come from the standard AWS credential provider chain or an IAM role |
| `DYNAMODB_TABLE_NAME` | Single-table name; CloudFormation template creates `hotel-elara-main` |
| `DYNAMODB_ROOMS_INDEX`, `DYNAMODB_GUEST_BOOKINGS_INDEX`, `DYNAMODB_ADMIN_BOOKINGS_INDEX` | Index names; template creates `GSI1` and `GSI2` |
| `COGNITO_USER_POOL_ID`, `COGNITO_APP_CLIENT_ID` | Required for Cognito authentication |
| `COGNITO_APP_CLIENT_SECRET` | Optional server-only secret for a confidential Cognito app client |
| `COGNITO_ADMIN_GROUP` | Cognito group that grants server-side admin access; defaults to `Admins` |
| `S3_BUCKET_NAME` | Private S3 bucket for room images |
| `S3_UPLOAD_MAX_BYTES` | Upload size cap; defaults to 5 MiB |

An environment variable is configuration only; it does not prove that the AWS resource exists.

## AWS setup

1. Select an AWS account and region, authenticate locally with AWS SSO/CLI, and ensure the deployment identity can create DynamoDB and S3 resources.
2. Deploy [docs/aws/dynamodb-s3.yml](./docs/aws/dynamodb-s3.yml):

   ```powershell
   aws cloudformation deploy --template-file docs/aws/dynamodb-s3.yml --stack-name hotel-elara-data --region $env:AWS_REGION
   aws cloudformation describe-stacks --stack-name hotel-elara-data --region $env:AWS_REGION --query "Stacks[0].Outputs"
   ```

3. Set `DYNAMODB_TABLE_NAME=hotel-elara-main`, the S3 output as `S3_BUCKET_NAME`, the chosen `AWS_REGION`, and `DATA_STORE=dynamodb` in the server environment.
4. Give the API runtime role least-privilege DynamoDB access to the named table and its `/index/*` resources for `GetItem`, `PutItem`, `UpdateItem`, `BatchGetItem`, `Query`, and `TransactWriteItems`. Give it `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` only for `arn:aws:s3:::<bucket>/room-images/*`.
5. Configure a Cognito user pool and app client as described in [docs/aws/setup.md](./docs/aws/setup.md). Create the `Admins` group in Cognito and manually add trusted staff; there is no public admin registration.
6. Configure `CLIENT_ORIGINS` with the exact deployed frontend origin. Never use `*` with credentialed requests.

No AWS resources were created or verified as part of this change.

## Architecture and data

React communicates with Express through `/api`; only backend repositories access DynamoDB. Services contain room, image, dashboard, and booking rules; routers validate input and call those services. Details are in:

- [Architecture](./docs/architecture/overview.md)
- [DynamoDB schema and access patterns](./docs/database/schema.md)
- [API endpoints](./docs/api/endpoints.md)
- [AWS and Cognito setup](./docs/aws/setup.md)

Bookings snapshot the nightly price and guest/room details. A DynamoDB transaction conditionally writes the booking, validates the room is active, and reserves every occupied room-night. Check-in is a future UTC date, checkout is exclusive, and stays are limited to 98 nights so a transaction remains within DynamoDB's 100-action limit.

## Authentication and safety

- Cognito JWT signature, issuer, app-client, token-use, and expiry are checked server-side using `aws-jwt-verify`.
- Access and refresh tokens are stored in HTTP-only, same-site cookies; production cookies use `Secure`. The API supports refresh and revocation.
- Admin routes require the server-verified Cognito group in the access-token claims. A frontend role is never accepted as authorization.
- Guest booking reads and cancellation enforce ownership by Cognito `sub`; non-owned IDs return 404.
- Room images are uploaded through Express, validated by size, MIME type, and file signature, then stored in private S3. Browsers receive expiring read URLs, not AWS credentials.

## Known limitations

- AWS account resources/credentials are not configured here, so DynamoDB transactions, Cognito operations, and S3 uploads require cloud setup and have not been integration-tested.
- Cognito signup and password login require an app client with `USER_PASSWORD_AUTH` enabled and email verification configured. Admin accounts must be provisioned and placed in the admin group by a trusted operator.
- The development room seed is not production inventory. Import real room records into DynamoDB before enabling production traffic.
- Contact message delivery, payment processing, guest-facing booking detail pages beyond the account list, and chatbot functionality are not implemented.
