# S3 asset storage setup

Hotel Elara uses the existing private S3 bucket for room photographs and versioned public website media. Vercel continues to host the React/Vite frontend and Express API. The bucket has no public access; the API issues short-lived presigned `GetObject` URLs. No CDN or CloudFront resources are used.

## Architecture and key layout

The existing `RoomImagesBucket` resource in [dynamodb-s3.yml](./dynamodb-s3.yml) is extended in place. It keeps its generated bucket name, has all four Block Public Access settings enabled, uses bucket-owner-enforced ownership, disables ACLs, encrypts objects with SSE-S3, enables versioning, and denies non-HTTPS requests. CloudFormation retains the bucket if the stack is deleted or the resource must be replaced.

Keys are organized by role:

```text
public/
  hotel/<version>/
  rooms/<version>/
  restaurant/<version>/
  facilities/<version>/
  website/<version>/
room-images/<room-id>/<uuid>.<extension>
temporary/uploads/                 # reserved; lifecycle cleanup only
private/                           # reserved; no application upload or read route
```

Prefixes are organizational, not independent security boundaries. Every object remains private. Do not put booking documents, identity records, or other sensitive objects under `public/`. There is currently no booking-document or user-profile image feature; the reserved `private/` prefix has no runtime permissions or access route.

Room image metadata (asset ID, object key, category, MIME type, size, room ID, visibility, uploader, timestamps, and optional ETag) remains embedded in the existing room DynamoDB item. Existing `PK`/`SK`, GSIs, room fields, and old `room-images/` keys are preserved. No new table or migration is required.

## Bucket and IAM configuration

Deploy or update the existing data stack. Review the change set, and use the same stack that owns the current table and room-image bucket:

```powershell
aws cloudformation deploy --template-file docs/aws/dynamodb-s3.yml --stack-name hotel-elara-data --region $env:AWS_REGION
aws cloudformation describe-stacks --stack-name hotel-elara-data --region $env:AWS_REGION --query "Stacks[0].Outputs"
```

The stack outputs `RoomImagesBucketName` and `S3AssetAccessPolicyArn`. Set the returned bucket name as `S3_BUCKET_NAME`. Attach the output managed policy to the API's runtime identity through the deployment platform/IAM operator. It grants object actions only under `room-images/*` and `public/*`; it does not grant bucket-wide listing, ACL changes, policy changes, or access to `private/*`. The template does not create or attach a compute role. DynamoDB access remains a separate existing runtime policy.

`temporary/uploads/` objects expire after the configured retention period. Noncurrent object versions are retained for 30 days by default. Change the CloudFormation parameters only when the retention policy has been reviewed. The template does not delete the current object version on expiration of the noncurrent-version rule.

## Environment variables

Configure these on the Express server only:

| Variable | Default | Purpose |
|---|---:|---|
| `S3_BUCKET_NAME` | empty | Existing bucket output from CloudFormation |
| `AWS_REGION` | empty | Region for AWS SDK v3; credentials use the standard provider chain |
| `S3_UPLOAD_MAX_BYTES` | `5242880` | Maximum room image size (5 MiB) |
| `S3_PUBLIC_ASSET_PREFIX` | `public` | Safe, single path segment for public website media |
| `S3_PUBLIC_ASSET_VERSION` | `v1` | Version path used by the static asset sync command |
| `S3_PRESIGNED_URL_TTL_SECONDS` | `900` | Presigned read lifetime; maximum accepted value is one hour |

Set these Vite variables only after the matching version has been uploaded:

| Variable | Default | Purpose |
|---|---:|---|
| `VITE_USE_S3_ASSETS` | `false` | Switch static media from local `/images` to the API asset endpoint |
| `VITE_S3_PUBLIC_ASSET_VERSION` | `v1` | Must match `S3_PUBLIC_ASSET_VERSION` used for upload |
| `VITE_API_BASE_URL` | `/api` in production | Express API base URL |

Vite variables are public browser configuration. Never put AWS credentials, secrets, or privileged S3 operations in them. Local development imports checked-in images from `client/src/assets/images` by default and does not require AWS.

## Syncing the existing website images

After setting `AWS_REGION`, `S3_BUCKET_NAME`, and `S3_PUBLIC_ASSET_VERSION` in `server/.env` (or the operator shell), run from the repository root:

```powershell
npm run assets:sync --prefix server
```

The command syncs supported images from `client/src/assets/images` to categorized `public/<category>/<version>/` keys. It sets MIME type, immutable browser cache metadata, SSE-S3, and a SHA-256 metadata value. Re-running with identical content is safe. It refuses to overwrite an existing versioned key with different bytes; increment `S3_PUBLIC_ASSET_VERSION` and sync again when replacing an asset. No AWS upload is performed during tests or builds.

Review and optimize image dimensions/compression before syncing. The sync command intentionally does not resize or recompress files. Uploads from the Admin room-management page remain separate: administrators can upload JPEG, PNG, WebP, or AVIF; the API checks size and file signature and writes a unique object key.

## Asset retrieval

With `VITE_USE_S3_ASSETS=true`, the website's image constants point to:

```text
GET /api/assets/public/:category/:version/:filename
```

The Express API allowlists public categories and safe filename/version segments, creates a fresh short-lived S3 GET signature, and responds with a non-cacheable redirect. The object response has immutable cache metadata because public objects use versioned keys. The presigned URL is temporary and is not stored in DynamoDB. Uploaded room images are signed by the API when room records are returned; AWS credentials never reach the browser.

The existing admin upload and delete endpoints remain protected by the administrator session, role check, trusted-origin/CSRF middleware, and per-IP rate limit. Room-image keys remain canonical references in DynamoDB. The service refuses to delete a room image if another room item references the same key. If the DynamoDB reference is removed but S3 deletion fails, the API reports an error and logs the key for operator reconciliation rather than silently reporting success.

Private asset access is intentionally not exposed until a real application feature has a persistent owner relationship and authorization rules. Do not add a generic key-based private read route. When adding such a feature, authorize the asset owner and entity permissions in Express before signing a short-lived URL, and keep private object cache headers private/no-store.

## Migration and rollout

1. Deploy the CloudFormation update to the stack that owns the current bucket; inspect the change set and confirm it does not replace the table or bucket.
2. Set server environment values and apply `S3AssetAccessPolicyArn` to the server runtime identity. Keep the existing room-image prefix permissions until verified.
3. Run `npm run assets:sync --prefix server`. Confirm the command reports all source images as uploaded or unchanged.
4. Build and deploy the frontend with `VITE_USE_S3_ASSETS=true` and a matching `VITE_S3_PUBLIC_ASSET_VERSION`. Deploy the API with the matching S3 prefix/version and presigned TTL.
5. Verify the home page, rooms, hotel/dining/facility pages, and room detail pages in a browser. Verify an image request redirects to a signed S3 URL and that direct unsigned S3 access is denied.
6. Keep the source-controlled files in `client/src/assets/images` during rollout and rollback. Existing room database records that still contain `/images/<filename>` paths are resolved to the corresponding bundled images by the client.

No automatic copy from S3 to DynamoDB is needed for existing room-image records: their S3 object keys and metadata remain unchanged. Existing `/images/<filename>` room fields are resolved to fresh S3 signatures at response time after matching static assets have been synced; their DynamoDB references are not rewritten. With local media enabled, the client maps those legacy paths to the matching imported image. The website-static sync uploads source-controlled assets but does not create DynamoDB records.

## Security considerations

- The bucket stays private; all Block Public Access settings remain enabled and ACLs are disabled.
- HTTPS is enforced by bucket policy. The API uses the server-side AWS credential provider chain.
- Admin upload is rate-limited and accepts only supported image MIME types whose byte signatures match; SVG, executables, and unknown formats are rejected.
- S3 keys are generated by the service, not from client filenames. Object key prefixes are validated and never treated as authorization on their own.
- Public content means intended for display, not publicly readable from the bucket. Short-lived presigned URLs may be visible in browser network tools while valid.
- Do not store presigned URLs in DynamoDB or commit credentials, production URLs, or sensitive files.
- This configuration contains no CDN, CloudFront distribution, edge cache, or CDN custom domain.

## Troubleshooting

| Symptom | Check |
|---|---|
| `S3_NOT_CONFIGURED` | Confirm server-side `AWS_REGION` and `S3_BUCKET_NAME`; restart/redeploy after changes |
| S3 `AccessDenied` | Confirm the API runtime identity has `S3AssetAccessPolicyArn` attached and the object is under an allowed prefix |
| Static asset returns 404 | Confirm category, version, and filename in the URL match the successful sync output |
| `assets:sync` reports different content at an existing key | Increment `S3_PUBLIC_ASSET_VERSION`, sync, and redeploy the frontend with the same version |
| Upload rejected | Confirm actual file bytes match JPEG, PNG, WebP, or AVIF and file size is within `S3_UPLOAD_MAX_BYTES` |
| S3 image deletion reports failure after room metadata update | Use the logged object key to inspect the bucket; the key is no longer referenced by that room and can be reconciled manually |
| Browser keeps showing an old image | Increment the version, upload the new key, and rebuild with the same Vite version; do not overwrite immutable keys |

## Rollback

1. Set `VITE_USE_S3_ASSETS=false` and redeploy the frontend. Vite serves the checked-in assets bundled from `client/src/assets/images`; legacy `/images/<filename>` room records continue to resolve to those bundled files.
2. Do not delete the S3 bucket, old object versions, or room image objects. Existing database records still reference room image keys.
3. Keep the private bucket policy and Block Public Access settings in place. Remove IAM access only after confirming the deployed API no longer needs it.
4. If rolling back the CloudFormation stack, review the change set. `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain` protect bucket data; do not manually delete retained resources as part of rollback.

## Deployment boundary

Repository changes provide the service, endpoints, asset sync command, CloudFormation configuration, and documentation. They do not deploy AWS resources, upload assets, configure Vercel secrets/IAM, or verify live AWS permissions. Perform those operator actions in a non-production environment first; no live AWS integration test is claimed.
