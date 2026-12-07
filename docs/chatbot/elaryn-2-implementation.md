# Elaryn 2.0 — Hotel Elara integrated virtual concierge

## Deployment identity

| Setting | Value |
| --- | --- |
| Lex bot name | `Elaryn-2-0` |
| Bot ID | `5WTVMGPODH` |
| AWS Region | `us-east-1` |
| Locale | `en_US` |
| Published version | `3` |
| Test alias | `Elaryn2Test` |
| Test alias ID | `FIVJNMT9RP` |
| Session idle timeout | 600 seconds |
| Payment mode | Razorpay Test Mode only |

The existing `Elaryn` bot (ID `VCRFISLNNO`) is a separate resource and was not modified.

## Architecture

```text
React public website
  └─ ElarynChatWidget
      └─ POST /api/chatbot/messages
          ├─ Same-origin + optional guest-session validation
          ├─ AWS credential provider chain + SigV4
          │    └─ Amazon Lex V2 RecognizeText (us-east-1)
          └─ Express intent fulfillment
               ├─ Current active room inventory and availability
               ├─ Current published facilities CMS entries
               ├─ Verified hotel profile/contact details
               └─ Authenticated guest booking list (owner-scoped)
```

Lex recognizes intent and collects slots. Express remains the authority for inventory, dates, guest ownership, pricing, bookings, and payment. No booking or cancellation mutation is performed as a side-effect of a chat message.

### Region separation

Keep `AWS_REGION` at the configured region for the existing DynamoDB/S3 resources (the current example uses `ap-south-1`). Set `LEX_REGION=us-east-1` only for the new Lex bot. Do not move the hotel database or S3 bucket to follow the bot.

## Intents

| Intent | Purpose | Main slots |
| --- | --- | --- |
| GreetingIntent | Start concierge conversation | — |
| RoomDiscoveryIntent | Search current active rooms by category, bed type, guest count, and nightly budget | RoomCategory, BedType, NumberOfGuests, MaxBudget |
| RoomAvailabilityIntent | Check date-specific room availability | CheckInDate, CheckOutDate, NumberOfGuests, RoomCategory |
| RoomPriceIntent | Show current room nightly rates or stay quotes | RoomCategory, CheckInDate, CheckOutDate, NumberOfGuests |
| ReservationIntent | Find matching rooms and hand off to the authenticated website reservation flow | CheckInDate, CheckOutDate, NumberOfGuests, RoomCategory |
| BookingManagementIntent | List a signed-in guest's own bookings and identify requested operation | BookingAction |
| BookingCancellationIntent | Explain and route to the authenticated cancellation page | — |
| HotelFacilitiesIntent | Answer from published CMS facilities only | FacilityTopic |
| HotelInformationIntent | Address, contact, check-in/out, front desk | HotelTopic |
| PaymentHelpIntent | Explain secure Razorpay Test Mode checkout | — |
| SupportContactIntent | Concierge contact hand-off | — |
| FallbackIntent | Recover unsupported requests | — |

Custom slot types: `RoomCategory`, `BedType`, `BookingAction`, `HotelTopic`, `FacilityTopic`. Room-category values cover the current inventory categories, including `King` and `Queen`.

## Backend contract

- `POST /api/chatbot/messages` receives `{ sessionId, message }`.
- Lex session IDs are random browser-session identifiers. They are not identity credentials.
- The route is rate-limited and uses the same trusted-origin handling as other write endpoints.
- `optionalAuth` allows public questions, while a valid existing guest session is required before returning booking details.
- Room candidates come from the existing active-room service. Date-based availability and stay prices are re-evaluated with the existing booking quote service, which checks confirmed reservations and non-expired room-night holds and calculates the server-side tax/fee/cancellation breakdown.
- Full server-calculated quotes and reservation creation remain in the booking flow. The current guest quote and booking endpoints are protected by authentication and CSRF.
- Cancellation, modifications, invoices, payment retries, and checkout continue through Guest Account and existing owner-verified APIs.
- Facilities answers use published editorial CMS entries. Seed/development-only facility hours are not exposed as live operating hours.

## Payment and guest data

- `PAYMENT_MODE=test` only; the existing server rejects live Razorpay key IDs.
- Chat must never collect payment card numbers, CVVs, UPI PINs, passwords, or OTPs.
- A successful Lex response is not a reservation confirmation.
- Guest account data is not attached to unauthenticated conversations.
- Do not put AWS credentials, Razorpay secrets, or guest session cookies in Lex slot values or browser code.

## Environment

Add the following server-only settings:

```dotenv
# Keep the existing DATA_STORE and AWS_REGION values unchanged.
LEX_REGION=us-east-1
LEX_BOT_ID=5WTVMGPODH
LEX_BOT_ALIAS_ID=FIVJNMT9RP
LEX_LOCALE_ID=en_US
PAYMENT_MODE=test
```

The Express runtime needs an AWS standard credential provider source (for example, a platform-attached workload role or supported credential broker). Static access keys must not be committed to the repository or Vite environment variables.

## IAM runtime permission

A narrowly scoped identity policy was created:

- Policy ARN: `arn:aws:iam::971528888670:policy/application/HotelElaraElaryn2LexRuntime`
- Action: `lex:RecognizeText`
- Resource: `arn:aws:lex:us-east-1:971528888670:bot-alias/5WTVMGPODH/FIVJNMT9RP`

It is intentionally **not attached yet**. The application host's actual runtime IAM principal must be identified first. A Vercel account lookup did not find a project linked to this repository, and the AWS account did not expose a clearly identifiable Hotel Elara runtime role. Attach this policy, or an equivalent permission, only after the host identity is confirmed; do not attach it to the Lex service role. For a Vercel-hosted runtime, prefer short-lived Vercel OIDC credentials exchanged with AWS STS over long-lived static AWS keys. Then verify the deployed API can assume its credential chain and make a text turn.

## Verification checklist

1. Confirm the `Elaryn2Test` alias status is `Available`.
2. Configure the server environment and runtime AWS identity.
3. Attach the runtime policy to the actual API host role.
4. Start the server with the existing data store and test Razorpay configuration.
5. Test greeting, room search, future date availability, hotel information, and facilities.
6. Test an unauthenticated booking-list request and confirm it requires sign-in.
7. Sign in and verify that only that guest's bookings are returned.
8. Confirm checkout still uses the existing Razorpay Test Mode flow and server payment verification.
9. Run backend tests, frontend tests, lint, and production builds before merging.

## Release status

The Lex bot locale is built and bot version `3` is `Available`; the `Elaryn2Test` alias points to version `3` and is `Available`. Live `RecognizeText` smoke tests passed for greeting, room discovery, hotel information, availability, reservation, cancellation, payment help, facilities, support, and BookingAction classification (`View`, `Invoice`). A multi-turn availability test collected check-in, check-out, and guest count in sequence.

GitHub Actions run #26 (`47883280029`) on commit `30fc439` completed `npm ci` and the client production build successfully. The test job reported 170 passing and 6 failing tests; all four added chatbot API tests passed. The failures are in existing authentication/OTP, editorial image upload, and observability tests. Lint reported one `preserve-caught-error` issue in the unrelated dining-image migration script; branch commit `38d2e6f` adds the caught filesystem error as the cause, but a post-fix lint run is not yet recorded.

The branch implementation and narrow Lex runtime IAM policy are prepared. The policy is intentionally not attached because the connected Vercel account shows no project linked to this repository and no matching server runtime IAM principal has been established. The website integration therefore is not live yet; finish runtime identity/OIDC wiring and rerun all CI checks before merging.
