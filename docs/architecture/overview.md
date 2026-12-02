# Architecture overview

## Runtime shape

```text
React + Vite browser
        | HTTPS / JSON + same-site HTTP-only cookies
        v
Express API (/api)
  routes -> Zod validation -> domain services -> repository
                                  |                 |
                                  |                 +-- development: in-memory seed
                                  +-- Cognito JWT / profile operations
                                  +-- S3 room-image operations
                                                    |
                                                    +-- production: DynamoDB single table
```

The browser never accesses DynamoDB or receives AWS credentials. Public room data, availability, bookings, profile changes, dashboard statistics, and inventory operations go through Express. Hotel editorial content and shipped photography remain static client assets; room inventory and reservation data do not use fixtures unless `VITE_USE_FIXTURES=true` is explicitly set in a development build.

## Backend boundaries

- `server/src/routes/`: HTTP paths and request/response mapping.
- `server/src/validators/`: server-side request schemas.
- `server/src/services/`: booking, room, dashboard, Cognito, and S3 business operations.
- `server/src/repositories/`: DynamoDB and development-only memory persistence.
- `server/src/middleware/`: Cognito token verification and admin group authorization.
- `server/src/config/`: environment parsing and AWS SDK clients.

The server uses IAM role/default SDK credential-chain configuration. Static AWS access keys are not supported in the environment examples.

## Frontend integration

`client/src/services/api/httpClient.js` is the shared Axios client. It includes credentials for HTTP-only cookies and retries one failed request after a session refresh. Authenticated guest and admin routes are gated for user experience; server middleware independently enforces all authorization.

## Runtime modes

- Development/test: `DATA_STORE=memory`; three sample rooms are loaded, with atomic in-process reservation behavior. Data is volatile and this mode refuses production.
- Production: set `DATA_STORE=dynamodb`, a region and table name, and configure Cognito. Image management additionally needs a private S3 bucket. Cloud settings are not inferred from sample values.

## Later chatbot work

Do not add chatbot endpoints/UI to this phase. A future Lex V2/Lambda integration should call the same room availability, room detail, and booking services through an authenticated internal adapter, rather than duplicating business rules or reading DynamoDB directly.
