# Hotel Elara - AI Handoff

Source code and checked-in configuration are authoritative. The project has no live AWS, SMTP, or SMS integration verification; deployment configuration and end-to-end testing remain operator responsibilities.

## Current architecture

- React/Vite communicates with an Express API. The browser never receives AWS credentials and never accesses DynamoDB directly.
- The existing private S3 bucket stores room images and versioned public website assets. Public media uses an API-generated short-lived presigned redirect; `VITE_USE_S3_ASSETS` remains false by default until the operator syncs the matching S3 version. Local development uses `/images` without AWS.
- The backend uses a DynamoDB single-table repository for production and a volatile memory repository for development/tests. Production startup requires DynamoDB, secure origins, authentication HMAC, SMTP, and S3 configuration.
- Custom registration and login use Argon2id password hashes, HMAC-hashed email OTP challenges, opaque HTTP-only session cookies, CSRF protection, and server-loaded `GUEST`/`ADMIN` roles.
- User profiles, hashed email/phone uniqueness locks, OTP challenges, sessions, and the one-time admin-bootstrap marker are DynamoDB item types in the existing table.
- Public registration creates guest accounts only. Admin provisioning requires a verified active account and a one-time server-only bootstrap token.
- Mobile OTP delivery is not currently integrated with a provider. Do not enable it or claim delivery until the selected provider's official DLT API documentation and credentials are available.
- Existing identity records can be imported with the former subject retained as `userId`; passwords are not migrated, users must reset passwords and verify contact details, and booking records remain unchanged.

## Local development and validation

From the repository root in PowerShell:

```powershell
npm install
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
npm run dev
```

For local work without AWS, set `DATA_STORE=memory` and provide an `AUTH_HMAC_SECRET` of at least 32 bytes. Configure SMTP to test email delivery. Memory data is discarded on restart.

```powershell
npm run test
npm run build
```

Backend tests use Node's built-in test runner. The frontend build is Vite. Live DynamoDB, SMTP, HTTPS cookie behavior, IAM permissions, restore procedures, and end-to-end deployment are not verified by these commands.

## Key references

- [Project setup and security boundaries](./README.md)
- [Authentication endpoints](./docs/api/endpoints.md)
- [DynamoDB item layouts and access patterns](./docs/database/schema.md)
- [Runtime architecture](./docs/architecture/overview.md)
- [AWS, IAM, email, migration, and deployment setup](./docs/aws/setup.md)
- [Private S3 asset storage, sync, rollout, and rollback](./docs/aws/s3-asset-storage-setup.md)
- [DynamoDB and S3 CloudFormation template](./docs/aws/dynamodb-s3.yml)

Do not delete existing AWS identity-service resources as part of application changes. Resource cleanup requires separate explicit approval.
