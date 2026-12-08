# Elaryn 2.0 — Hotel Elara integrated virtual concierge

## AWS deployment identity

| Setting | Value |
| --- | --- |
| Lex bot | `Elaryn-2-0` |
| Bot ID | `5WTVMGPODH` |
| AWS Region / locale | `us-east-1` / `en_US` |
| Test alias | `Elaryn2Test` (`FIVJNMT9RP`) |
| Alias status | `Available` |
| Alias target version | `8` |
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

Lex handles natural-language intent recognition and slot collection. The Lambda function `HotelElara-Elaryn2-Fulfillment` handles the hotel-specific fulfillment. All 11 custom intents in published bot version 8 have active fulfillment code hooks. Optional/no-slot intents proceed from their initial dialog hook to `FulfillIntent`; required-slot intents retain the prompted multi-turn sequence and invoke fulfillment after the final required slot.

## Lambda data and behavior

The Lambda execution role is `HotelElaraElaryn2LambdaExecutionRole`. Its inline policy permits:
- `dynamodb:Query` on the existing `hotel-elara-main` table and its `GSI1` index in `ap-south-1`.
- CloudWatch log stream creation and log writes for this function's log group.

It does not have booking-write, payment, or guest-account data permissions.

The handler in `server/lambda/chatbot-fulfillment/index.py`:
- Queries active room records from the existing table's `GSI1` partition.
- Filters rooms by category, bed type, guest count, currency and optional nightly budget.
- Checks room-night records on the base table using a strongly consistent query. Active reservations and unexpired holds block availability; expired holds do not.
- Validates date format, future check-in, checkout after check-in and the 98-night maximum using Hotel Elara's `Asia/Kolkata` calendar date.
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

The Lambda source in this branch adds a session-attribute state machine for follow-up dates after room discovery. It is covered by `server/lambda/chatbot-fulfillment/test_handler.py`; CI runs this with Python's standard `unittest` runner. The live Lambda currently needs the updated source package deployed before this follow-up behavior and day-first date parsing are available in AWS. Do not assume a GitHub branch commit automatically updates an AWS Lambda function.
To deploy the updated handler from PowerShell after reviewing the PR branch:

```powershell
Set-Location server/lambda/chatbot-fulfillment
Compress-Archive -Path .\index.py -DestinationPath .\function.zip -Force
aws lambda update-function-code --function-name HotelElara-Elaryn2-Fulfillment --region us-east-1 --zip-file fileb://function.zip
aws lambda wait function-updated --function-name HotelElara-Elaryn2-Fulfillment --region us-east-1
Remove-Item .\function.zip
```

This package contains only `index.py`; boto3 is available in the Python 3.12 Lambda runtime. Use an AWS deployment identity that is allowed to update this one test Lambda. This updates the test Lambda's unqualified function code used by both test aliases; it does not change the Lex bot version or attach new database permissions.

## Verification and release status

Verified in AWS:
1. Bot `Elaryn-2-0` is `Available`; alias `Elaryn2Test` is `Available` and points to bot version 8. Versions 6 and 7 remain published and available as rollback targets.
2. Both `Elaryn2Test` (published version 8) and `TestBotAlias` (Draft) have their locale setting pointed to the `HotelElara-Elaryn2-Fulfillment` Lambda ARN. Direct Lex Runtime tests against `TestBotAlias` returned Lambda fulfillment for greeting and room discovery.
3. All 11 custom intents in bot version 8 have active fulfillment code hooks; Lambda invocation is restricted to the test alias.
4. The Lambda function is active with successful configuration update status; the Lex service has scoped invoke permission.
5. Direct Lex `RecognizeText` smoke tests on the v8 test alias completed Lambda fulfillment for greeting, room discovery, hotel information, facilities intent, and payment help. The facilities response correctly reports that no published facility entry is currently available.
6. Multi-turn room availability passed: Lex collected check-in, check-out and guest count, then Lambda returned date-specific room-night availability results. Multi-turn reservation passed: Lex collected check-in, check-out, guest count and room category, then Lambda returned matching rooms and directed the guest to complete booking on the authenticated website.
7. Optional/no-slot intents now use `FulfillIntent` after the initial dialog hook; the final required slots in `RoomAvailabilityIntent` (`NumberOfGuests`) and `ReservationIntent` (`RoomCategory`) now use `FulfillIntent` after capture. The prior v6/v7 versions remain available for rollback.
8. Earlier room/facility invocations exposed a DynamoDB `Decimal` JSON-serialization error. The deployed Lambda includes a `Decimal` serializer; post-update logs show no repeat of that exception.

GitHub Actions run #39 (run ID `47896075545`) on branch commit `e540f15`:
- `npm ci`: passed.
- Client production build: passed.
- Client/server ESLint: passed.
- Python Lambda `py_compile`: passed.
- Tests: 171 passed, 6 failed. The six remaining failures are in existing OTP/authentication, editorial image upload, and observability tests; the chatbot API tests pass.

The current test alias has been exercised directly through Lex Runtime. A fresh direct check returned five room cards from DynamoDB through Lambda. This is not a deployed website end-to-end test; the Express hosting runtime identity still blocks production activation. The new branch-only follow-up/date handler changes are not in the deployed Lambda package until the deployment steps above are run.

## Remaining before merge / website activation

1. Resolve the six remaining existing CI test failures without skipping tests or weakening assertions.
2. Identify the actual Express hosting runtime principal and grant only the scoped `lex:RecognizeText` permission (or configure verified OIDC → STS).
3. Deploy the updated `server/lambda/chatbot-fulfillment/index.py` package to `HotelElara-Elaryn2-Fulfillment` in `us-east-1`, then retest date follow-ups and India date parsing through both Lex aliases.
4. Configure the server-only Lex environment variables and an AWS credential provider for the actual host; test the React widget through the deployed website.
4. Publish facility CMS records if the facilities intent is expected to return a detailed facilities list; it currently responds safely that no published entry is available.
5. Keep PR #31 in draft until the above checks pass. Do not modify or replace the original `Elaryn` bot.
