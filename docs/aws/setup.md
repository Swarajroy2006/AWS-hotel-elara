# AWS setup

## DynamoDB and S3

The repository includes [dynamodb-s3.yml](./dynamodb-s3.yml). It creates:

- `hotel-elara-main`, on-demand DynamoDB table, primary keys `PK`/`SK`, `GSI1`, `GSI2`, server-side encryption, and point-in-time recovery.
- A private S3 room-image bucket with public access blocked, owner-enforced ownership, AES-256 default encryption, and a 30-day noncurrent-version lifecycle policy.

Deploy with the AWS CLI:

```powershell
aws cloudformation deploy --template-file docs/aws/dynamodb-s3.yml --stack-name hotel-elara-data --region $env:AWS_REGION
aws cloudformation describe-stacks --stack-name hotel-elara-data --region $env:AWS_REGION --query "Stacks[0].Outputs"
```

Set the returned bucket name in `S3_BUCKET_NAME`. Set `DYNAMODB_TABLE_NAME=hotel-elara-main`, `AWS_REGION`, and `DATA_STORE=dynamodb`. The template provisions data resources only, not a compute role or user pool.

Run the API on a role with least-privilege access:

- DynamoDB table and indexes: `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `BatchGetItem`, `Query`, `TransactWriteItems`.
- `arn:aws:s3:::<bucket>/room-images/*`: `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`.
- Cognito user-pool user operations: allow only the actions needed by the server's signup, confirmation, sign-in, refresh/revoke, password recovery, profile read, and profile update flows.

Use AWS IAM roles in hosted environments and an AWS SSO/default credential chain locally. Never copy credentials into source or a Vite environment variable.

## Cognito

Create a Cognito User Pool in the same AWS region. Configure email as the sign-in/verification method, collect `given_name` and `family_name`, and enable self-service guest sign-up. Configure an app client that supports `USER_PASSWORD_AUTH` and refresh-token authentication. The server may use a confidential app client; if it has a client secret, put that secret only in `COGNITO_APP_CLIENT_SECRET` on the API server.

Set:

- `COGNITO_USER_POOL_ID`
- `COGNITO_APP_CLIENT_ID`
- Optional `COGNITO_APP_CLIENT_SECRET`
- `COGNITO_ADMIN_GROUP=Admins` (or another group name in the server environment)

Create the configured Cognito group manually and add staff accounts through a trusted operator workflow. This application exposes no admin registration or role-promotion endpoint. Cognito access tokens must contain the groups claim for the selected user pool/client configuration.

The server validates access token signature, issuer, client ID, token use, and expiry using the Cognito JWKS. It sets access/refresh tokens in HTTP-only same-site cookies and uses the Cognito refresh-token flow. Password login requires the app-client flow to be enabled; MFA/challenge sign-in is not implemented.

## S3 image handling

The API accepts one room image at a time through `POST /api/admin/rooms/:roomId/images` as multipart field `image`. Allowed MIME types are JPEG, PNG, and WebP; the server checks file signatures and enforces `S3_UPLOAD_MAX_BYTES` (default 5 MiB). The API stores only S3 keys and metadata in the room record, and returns short-lived presigned read URLs. It does not expose AWS credentials or public bucket access.

Uploads require the Cognito admin group. If an S3 upload succeeds but DynamoDB metadata fails, the API attempts to delete the orphaned object. If cleanup also fails, it reports an explicit error and logs the key for operator cleanup. Delete removes the S3 object first and then the DynamoDB reference; retry is safe if the metadata write fails.

## Deployment checks

- Use HTTPS and set `NODE_ENV=production`.
- Use `DATA_STORE=dynamodb`; production refuses the memory repository.
- Set exact `CLIENT_ORIGINS`, table, bucket, pool, and app-client values.
- Assign an IAM role to the API runtime and verify CloudWatch logging/alerts.
- Enable backups and review table/bucket retention according to operational policy.
- Validate the Cognito, DynamoDB, and S3 workflows in a non-production AWS account before production.
