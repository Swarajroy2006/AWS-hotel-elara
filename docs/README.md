# Hotel Elara Documentation

This directory contains project, architecture, database, API, AWS, chatbot and operations documentation.

## Start here

1. [Project overview](./project-overview.md)
2. [System architecture](./architecture/overview.md)
3. [Data flow and booking lifecycle](./architecture/data-flow.md)
4. [DynamoDB schema and access patterns](./database/schema.md)
5. [API guide](./api/guide.md)
6. [Full endpoint inventory](./api/endpoints.md)
7. [OpenAPI contract](./api/openapi.json)
8. [AWS setup](./aws/setup.md)
9. [Elaryn chatbot status](./chatbot/elaryn-2-implementation.md)
10. [Operations runbook](./operations/runbook.md)
11. [Release status](./release-status.md)

## Existing detailed guides

- [DynamoDB and S3 CloudFormation template](./aws/dynamodb-s3.yml)
- [S3 asset storage setup](./aws/s3-asset-storage-setup.md)
- [Cloudinary profile photos](./cloudinary-profile-photos.md)
- [Original observability runbook](./operations/observability-runbook.md)

## Source of truth

A checked-in template does not prove a resource is deployed. A direct Lex test does not prove the hosted React widget is live. Branch-only code is not a main-branch feature.
