# Project Release and Status Notes

## Main branch baseline

The current `main` branch documents:
- React/Vite frontend and Express REST API.
- Production DynamoDB single-table repository with in-memory development/test adapter.
- Room catalog, date availability and transactional room-night booking holds.
- Guest/admin authentication, OTP, sessions, admin workflows and audit/operations.
- S3 room/public media and Cloudinary profile photos.
- SES/Brevo email adapters and IndiaHost SMS adapter.
- Razorpay Standard Checkout Test Mode only.
- API documentation and OpenAPI contract.

## Elaryn 2.0 feature branch

- Branch: `feature/elaryn-2-chatbot`
- Pull request: #31 (closed, not merged; draft state recorded by GitHub)
- Adds React chat widget, Express `/api/chatbot/messages`, Lex V2 Runtime integration, Lambda fulfillment source, and tests.
- Lambda reads room inventory, room-night reservations and published facilities; it has no booking-write or payment permissions by design.
- Lex and DynamoDB regions are intentionally separate.
- Do not treat branch code as deployed website functionality until merged, Lambda updated, hosted Express identity configured and website end-to-end tests passed.

## Known limitations

- The contact form does not deliver messages according to the current repository README.
- Razorpay live mode is intentionally unsupported.
- External services need their own credentials, DNS/account verification and IAM identity setup.
- The in-memory development repository does not persist data.
