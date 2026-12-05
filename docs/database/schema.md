# DynamoDB schema and booking model

The CloudFormation template defines one on-demand table (`hotel-elara-main`) with string primary-key attributes `PK` and `SK`, plus two all-projection GSIs:

| Index | Partition key | Sort key | Used for |
|---|---|---|---|
| Base table | `PK` | `SK` | Room detail, booking detail, and room-night reservations |
| `GSI1` | `GSI1PK` | `GSI1SK` | Room catalog and a guest's bookings |
| `GSI2` | `GSI2PK` | `GSI2SK` | Admin booking list |

## Item layouts

| Entity | Keys | Index keys | Important attributes |
|---|---|---|---|
| Room | `PK=ROOM#<roomId>`, `SK=META` | `GSI1PK=ROOMS`, `GSI1SK=ACTIVE#<roomId>` or `ARCHIVED#<roomId>` | room fields, status, timestamps, S3 image keys/metadata (asset ID, category, MIME type, size, visibility, uploader, timestamps, optional ETag) |
| Booking | `PK=BOOKING#<bookingId>`, `SK=META` | `GSI1PK=USER#<userId>`, `GSI1SK=<createdAt>#<bookingId>`; `GSI2PK=BOOKINGS`, `GSI2SK=<createdAt>#<bookingId>` | guest snapshot, room snapshot, dates, per-night historical price, total, status, occupied-night list |
| Room-night reservation | `PK=ROOM#<roomId>`, `SK=NIGHT#YYYY-MM-DD` | none | bookingId, `status=ACTIVE` or `RELEASED`, update time |
| User | `PK=USER#<userId>`, `SK=META` | none | profile, optional normalized email/phone, primary registration channel, Argon2id password hash, role, separate contact verification/account state, timestamps |
| Contact uniqueness lock | `PK=UNIQUE#EMAIL#<sha256>` or `UNIQUE#PHONE#<sha256>`, `SK=CONTACT` | none | userId, createdAt; transactionally created with the user and conditionally replaced on contact change |
| OTP challenge | `PK=OTP#<userId>`, `SK=<purpose>#<channel>` | none | challenge ID, destination, HMAC OTP hash, expiry, attempt count, consumedAt, numeric TTL; purposes separate registration, login, contact-change, and password-recovery challenges |
| SMS test OTP | `PK=TESTOTP#<sha256(phone)>`, `SK=CHALLENGE` | none | challenge ID, HMAC OTP hash, encrypted resend copy, issue/resend/expiry times, attempts, numeric TTL |
| Session | `PK=SESSION#<sha256(sessionToken)>`, `SK=META` | none | sessionId, userId, token hash, CSRF hash, expiry/activity/revocation metadata, numeric TTL |
| Admin bootstrap marker | `PK=SYSTEM#AUTH`, `SK=ADMIN_BOOTSTRAP` | none | completion timestamp; conditional write makes initial role promotion one-time |

Passwords are stored only as Argon2id hashes. Account OTP challenges store only an HMAC. The SMS test page stores an HMAC for verification and an AES-GCM-encrypted OTP copy for same-code resends; successful verification removes the encrypted copy and expires the record. Production access is administrator-only and restricted to the administrator's verified number. Session and CSRF tokens are stored only as SHA-256 hashes. Contact uniqueness locks store hashes of normalized email/phone values rather than duplicating raw contact data.

## Access patterns

- Browse/filter active rooms: query `GSI1` with `GSI1PK=ROOMS`, then filter status and requested features/rate in the service. No table scan.
- Room detail: base-table `GetItem`.
- Check room-night occupancy: consistent `BatchGetItem` of at most 98 nights for the room. Unprocessed keys are retried with bounded backoff; the repository returns an explicit error rather than treating incomplete results as available.
- Guest booking history: query `GSI1` with `GSI1PK=USER#<userId>`, descending by creation time. For existing accounts, set `userId` to the former subject so existing GSI owner keys remain valid; repository reads also tolerate legacy `userSub` records.
- Admin booking list: query `GSI2` with `GSI2PK=BOOKINGS`, descending by creation time.
- Booking detail: consistent base-table `GetItem`.
- Dashboard metrics: query room and booking indexes and aggregate current service data.
- User by ID: consistent base-table `GetItem`; user by email/phone: consistent lookup of the corresponding hashed uniqueness item, then user `GetItem`.
- Registration: transactionally insert the user and locks for supplied email/phone contacts with `attribute_not_exists` conditions to prevent duplicate identities under concurrent requests. Every account has a primary email or SMS contact; its verification controls activation.
- OTP verification: transactionally condition on challenge ID, HMAC, expiry, remaining attempts, and unconsumed status while applying the user verification/password update.
- SMS test OTP: conditional writes enforce resend cooldowns and rotation; verification consumes the challenge and its encrypted resend copy. Development use is loopback-only; production use requires an authenticated administrator, while valid Indian mobile numbers are not required to be pre-verified on the admin account.
- Session lookup/revocation: consistent `GetItem`/conditional `UpdateItem` by the session token hash. Code checks `expiresAtEpoch`; TTL cleanup is not an authorization check.

## Booking atomicity and transaction limits

Dates are interpreted as UTC calendar dates (`YYYY-MM-DD`). Check-in must be after the current UTC date; checkout must be later than check-in and is not reserved as a night. A stay may have at most 98 occupied nights. A creation transaction contains a room-active `ConditionCheck`, a booking `Put`, and one conditional reservation `Put` per night: at most 100 actions. Each night write permits only an absent reservation or one marked `RELEASED`. Concurrent writes to the same room-night key cannot both succeed.

Cancellation conditionally changes the booking and all its room-night records to `CANCELLED` / `RELEASED` in one transaction. The historical booking remains. Repeating cancellation after the record is already cancelled returns the existing booking. A cancelled room-night key may be reused, while the booking snapshot preserves history.

## Status transitions

```text
CONFIRMED -> CANCELLED  (before check-in; guest or admin)
CONFIRMED -> COMPLETED  (after check-out; admin only)
```

Reservations are created as `CONFIRMED` immediately because there is no payment or manual approval flow. `PENDING` is not created by this implementation. A status is never advanced from cancelled or completed.

## Existing-account migration

The profile importer preserves the former subject as `userId`, imports only profile fields, assigns `GUEST`, clears verification, and sets `PASSWORD_RESET_REQUIRED`. It never imports a password. Users must complete the normal email reset and fresh verification flow; optional phone values must be valid Indian mobile numbers. The importer is safe to rerun for records already imported in this state and stops on conflicting identity data. It does not update or delete bookings.
