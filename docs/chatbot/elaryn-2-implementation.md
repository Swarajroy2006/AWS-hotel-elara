# Elaryn 2.0 — Hotel Elara integrated virtual assistant

## AWS deployment identity

| Setting | Value |
| --- | --- |
| Lex bot | `Elaryn-2-0` |
| Bot ID | `5WTVMGPODH` |
| AWS Region / locale | `us-east-1` / `en_US` |
| Test alias | `Elaryn2Test` (`FIVJNMT9RP`) |
| Alias status | `Available` |
| Alias target version | `11` |
| Lambda function | `HotelElara-Elaryn2-Fulfillment` |
| Lambda runtime | Python 3.12 |
| Lambda region | `us-east-1` |
| DynamoDB region | `ap-south-1` |
| Payment mode | Razorpay Test Mode only |

The existing `Elaryn` bot (ID `VCRFISLNNO`) is a separate resource and remains untouched.

## Architecture

```text
React website chat widget
  └─ POST /api/chatbot/messages
      └─ Express API gateway
          ├─ trusted-origin and rate-limit checks
          ├─ optional guest-session authentication
          └─ AWS SigV4 → Lex V2 RecognizeText (us-east-1)
              └─ Lex intent recognition and slot collection
                  └─ Lambda fulfillment hook
                      └─ Python handler (read-only)
                          └─ DynamoDB hotel-elara-main (ap-south-1)
                              ├─ active room records
                              ├─ room-night reservation/hold records
                              └─ published facility content

Lambda → Lex response/session attributes → Express → React widget
```

**Fulfillment runs in AWS Lambda, not Express.** Express is the same-origin security and runtime gateway: it validates the request, forwards an authentication boolean and turn ID to Lex, then returns Lex/Lambda's response to the widget. The browser never calls Lex or Lambda directly.

Lex handles natural-language intent recognition and slot collection. The Lambda function `HotelElara-Elaryn2-Fulfillment` handles hotel-specific fulfillment and dialog validation. All 11 custom intents in published bot version 9 have active fulfillment code hooks. `RoomAvailabilityIntent`, `ReservationIntent`, and `FallbackIntent` also have the intent-level dialog code hook enabled. Required booking slots invoke the Lambda after successful capture using `slotCaptureSetting.codeHook`; invalid captured values are cleared and the same slot is re-elicited. The separate `elicitationCodeHook` remains enabled for slot-capture retries.

## Lambda data and behavior

The Lambda execution role is `HotelElaraElaryn2LambdaExecutionRole`. Its inline policy permits:
- `dynamodb:Query` on the existing `hotel-elara-main` table and its `GSI1` index in `ap-south-1`.
- CloudWatch log stream creation and log writes for this function's log group.

It does not have booking-write, payment, or guest-account data permissions.

The handler in `server/lambda/chatbot-fulfillment/index.py`:
- Queries active room records from the existing table's `GSI1` partition.
- Filters rooms by category, bed type, guest count, currency and optional nightly budget.
- Checks room-night records on the base table using a strongly consistent query. Active reservations and unexpired holds block availability; expired holds do not.
- Validates date format, future check-in, checkout after check-in and the 31-night maximum using Hotel Elara's `Asia/Kolkata` calendar date. These validations run during slot capture, before Lex advances to the next required slot, and are repeated during final fulfillment.
- Normalizes Indian day-first dates (`DD/MM/YYYY` and `DD-MM-YYYY`), ISO (`YYYY-MM-DD`), and `today` / `tomorrow` / `day after tomorrow` relative to Kolkata.
- Preserves a short availability follow-up after room discovery, so guests may type check-in date, check-out date and guest count without having to restart with the `Check room availability` quick prompt.
- Reads only published (`PUBLISHED`) facility content.
- Returns hotel contact, address and check-in/check-out information from the configured hotel profile.
- Returns indicative room rates only. These are not a confirmed booking quote; the website must calculate the final taxes, fees, promotions, cancellation terms and availability again before booking.

The Lambda intentionally does not create, modify or cancel bookings, initiate payments, or return guest booking records. Booking/account actions continue through the existing authenticated website and owner-verified Express APIs. Chat must never collect card numbers, CVVs, UPI PINs, passwords or OTPs.

**Source-of-truth boundary:** DynamoDB remains the persisted room and facility data source. The Lambda performs a limited read-only availability check for chat convenience; it does not replace the existing server-side booking quote, hold, payment-verification or booking-creation flow. The final website booking flow remains authoritative.

## IAM and trust boundaries

### Lex → Lambda

The Lambda function has resource-based permissions allowing `lexv2.amazonaws.com` to invoke it only from this account and these two aliases:
- Published test alias `Elaryn2Test`: `arn:aws:lex:us-east-1:971528888670:bot-alias/5WTVMGPODH/FIVJNMT9RP`
- Draft-only console alias `TestBotAlias`: `arn:aws:lex:us-east-1:971528888670:bot-alias/5WTVMGPODH/TSTALIASID`.

The `TestBotAlias` association is only for testing the editable Draft version in the AWS console. The website must continue using the published `Elaryn2Test` alias ID.

### Lambda → DynamoDB

The Lambda execution role is separate from the Lex service role and has read-only Query access to the table and `GSI1`, plus write-only CloudWatch log permissions as described above. Do not grant this function booking or payment mutation permissions.

### Express host → Lex

The API host separately needs `lex:RecognizeText` on the test alias. A narrowly scoped identity policy exists:
- Policy ARN: `arn:aws:iam::971528888670:policy/application/HotelElaraElaryn2LexRuntime`
- Action: `lex:RecognizeText`
- Resource: `arn:aws:lex:us-east-1:971528888670:bot-alias/5WTVMGPODH/FIVJNMT9RP`

That policy is attached to the verified local development identity `HotelElaraBackend`, which is configured in `server/.env`. The deployed Express principal is still unconfirmed because the connected Vercel account showed no project linked to this repository. Do not attach the policy to the Lex service role or an arbitrary IAM role. First identify the actual hosting platform and runtime identity; use a supported short-lived OIDC/STS federation mechanism where available. Until that is configured, the AWS Lex test alias can be exercised locally, but the deployed website's Lex API connection is not live.

Keep the regions separate: `LEX_REGION=us-east-1`; preserve the existing `AWS_REGION` / DynamoDB region configuration for the hotel application in `ap-south-1`.

## Express API contract

- `POST /api/chatbot/messages` receives `{ sessionId, message }`.
- The route is rate-limited, uses `optionalAuth`, and is behind the existing trusted-origin middleware.
- Express passes `elaraAuthenticated` and a unique `elaraTurnId` as Lex request attributes.
- Lambda's JSON response is placed in the Lex session attribute `elarynResponse`; Express returns it only when the turn ID matches the current request.
- Lex session IDs are random browser-session identifiers; they are not identity credentials.
- The route returns only selected response fields (message, intent, room cards, facilities, suggestions and account-action guidance).

## Server environment

Configure these server-only values for the Express runtime:

```dotenv
LEX_REGION=us-east-1
LEX_BOT_ID=5WTVMGPODH
LEX_BOT_ALIAS_ID=FIVJNMT9RP
LEX_LOCALE_ID=en_US
PAYMENT_MODE=test
```

Do not put AWS credentials, Razorpay secrets, guest cookies or other server secrets in Vite/browser variables. Do not move DynamoDB or S3 configuration to `us-east-1` just because Lex is in that region.

## Date-flow implementation status

The deployed Lambda contains the date and room-search follow-up state machine, slot-by-slot validation, fallback recovery, and day-first date parsing. The active test Lambda configuration is:
- Function state: `Active`
- Last update status: `Successful`
- Last modified: `2026-12-09T15:18:02Z`
- Code SHA-256: `RvSxby9IRvzdx1a1j/hGBJPc/2v3teCqM/UwrWxv/g4=`
- Runtime: Python 3.12

The published Lex test alias `Elaryn2Test` now targets bot version `11`. Its alias ID remains `FIVJNMT9RP`, so the website's existing `LEX_BOT_ALIAS_ID` value does not need to change. Version 10 remains available as a rollback target. The separate `TestBotAlias` continues to target Draft for console testing. Check-in/check-out prompts specify `DD/MM/YYYY` for consistent user-facing date convention. The React client must continue sending ISO `YYYY-MM-DD` values to Lex and the API after formatting the selected calendar date for display.

The 31-night maximum applies to the chatbot's search/validation path. The existing website booking quote and booking services remain authoritative for final availability, rates, taxes, fees, promotions, cancellation terms, holds, and booking creation.

## Verification and release status

Verified in AWS on December 9, 2026:
1. Bot `Elaryn-2-0` is `Available`; published alias `Elaryn2Test` is `Available` and points to bot version 11. Version 10 remains available as a rollback target.
2. `Elaryn2Test` (published version 9) and `TestBotAlias` (Draft) both point to the `HotelElara-Elaryn2-Fulfillment` Lambda ARN. Lambda resource permissions remain restricted to these two aliases.
3. All 11 custom intents in bot version 9 have active fulfillment hooks. The `RoomAvailabilityIntent`, `ReservationIntent`, and `FallbackIntent` have their intent-level dialog code hook enabled. The required slots for availability/reservation have successful-capture hooks enabled. Their date prompts specify `DD/MM/YYYY`; the frontend date picker must display that format while preserving ISO `YYYY-MM-DD` values in the API contract.
4. Lambda reports `State=Active` and `LastUpdateStatus=Successful`. Its execution role still has read-only DynamoDB `Query` access and CloudWatch logging only; no booking-write or payment permission was added.
5. Direct Lex Runtime tests against the published v9 alias passed:
   - Past check-in returns `Check-in must be a future date.` and re-elicits `CheckInDate`.
   - Checkout equal to or earlier than check-in returns `Check-out must be later than check-in.` and re-elicits `CheckOutDate`.
   - A stay longer than 31 nights returns `Maximum stay duration is 31 nights.` and re-elicits `CheckOutDate`.
   - Guest counts outside 1–12 are rejected and re-elicited immediately.
   - Unsupported input returns a helpful fallback response.
   - A user can interrupt an availability/reservation flow with `What time is check-in?`; Lex answers with hotel information rather than remaining stuck in the date flow.
6. Multi-turn availability and reservation searches both passed through Lambda to the existing DynamoDB table. Room cards remain indicative rates; the website must recalculate the final booking quote and availability.
7. The facilities intent currently reports that no published facility entry is available. Publish facility CMS entries if a detailed facilities response is required.

GitHub Actions run #57 (run ID `48330224673`) on the main branch:
- `npm ci`: passed.
- Client production build: passed.
- Client/server ESLint: passed.
- Python Lambda `py_compile`: passed.
- Focused Lambda tests: 19/19 passed.
- Full Node suite: 175/181 passed. Six unrelated existing OTP/authentication, editorial image upload, and observability tests still fail; chatbot-specific tests pass.

The AWS Lex runtime alias is verified. Local website testing should use `LEX_BOT_ALIAS_ID=FIVJNMT9RP` and the backend's existing AWS credentials. The deployed Vercel Express runtime identity remains unconfirmed because the connected Vercel account did not show a project linked to this repository; this is separate from the Lex/Lambda/DynamoDB integration.

## Remaining before production website activation

1. Resolve the six remaining unrelated CI test failures without skipping tests or weakening assertions.
2. Identify the actual deployed Express hosting runtime principal and grant only the scoped `lex:RecognizeText` permission (or configure verified OIDC → STS).
3. Verify the React widget end-to-end through the deployed website after its Express host is configured with the Lex runtime identity.
4. Publish facility CMS records if the facilities intent should return detailed facility information.
5. Do not modify or replace the original `Elaryn` bot.
