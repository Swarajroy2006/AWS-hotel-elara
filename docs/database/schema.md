# DynamoDB schema and booking model

The CloudFormation template defines one on-demand table (`hotel-elara-main`) with string primary-key attributes `PK` and `SK`, plus three all-projection GSIs:

| Index | Partition key | Sort key | Used for |
|---|---|---|---|
| Base table | `PK` | `SK` | Room detail, booking detail, and room-night reservations |
| `GSI1` | `GSI1PK` | `GSI1SK` | Room catalog and a guest's bookings |
| `GSI2` | `GSI2PK` | `GSI2SK` | Admin booking list, admin guest list (`GSI2PK=USERS`), and global audit log list (`GSI2PK=AUDIT_LOGS`) |
| `GSI3` | `GSI3PK` | `GSI3SK` | Legacy payment-order lookup and audit logs by actor (`GSI3PK=AUDIT_ACTOR#<actorUserId>`) |
| `GSI2` | `GSI2PK` | `GSI2SK` | Admin booking list |
| `GSI3` | `GSI3PK` | `GSI3SK` | Current and retried Razorpay order lookup |

## Item layouts

| Entity | Keys | Index keys | Important attributes |
|---|---|---|---|
| Room | `PK=ROOM#<roomId>`, `SK=META` | `GSI1PK=ROOMS`, `GSI1SK=ACTIVE#<roomId>` or `ARCHIVED#<roomId>` | room fields, status, timestamps, S3 image keys/metadata (asset ID, category, MIME type, size, visibility, uploader, timestamps, optional ETag) |
| Booking | `PK=BOOKING#<bookingId>`, `SK=META` | `GSI1PK=USER#<userId>`, `GSI1SK=<createdAt>#<bookingId>`; `GSI2PK=BOOKINGS`, `GSI2SK=<createdAt>#<bookingId>`; optional `GSI3PK=PAYMENT_ORDER#<orderId>`, `GSI3SK=BOOKING#<bookingId>` | guest/rooms snapshot (`rooms[]` + legacy `roomId`/`roomName` mirrors), dates, adults/children/guestCount, server-calculated `pricing` (subtotal, promo discount, GST, service fee, total), `promo`, `cancellationPolicy`, `timeline[]`, `invoiceId`, email statuses, booking status, payment status, amount in paise, demo payment attempt ID, optional Razorpay order/payment/transaction IDs, hold expiry |
| Payment-order lookup | `PK=PAYMENT_ORDER#<orderId>`, `SK=BOOKING#<bookingId>` | `GSI3PK=PAYMENT_ORDER#<orderId>`, `GSI3SK=BOOKING#<bookingId>` | bookingId, prior orderId, 90-day TTL; retained when a failed order is retried |
| Room-night reservation | `PK=ROOM#<roomId>`, `SK=NIGHT#YYYY-MM-DD` | none | bookingId, `status=HELD`, `ACTIVE`, or `RELEASED`; hold expiry epoch while held |
| Razorpay webhook event | `PK=RAZORPAY_EVENT#<eventId>`, `SK=META` | none | event type, booking/order/payment references, processed time, 90-day TTL |
| User | `PK=USER#<userId>`, `SK=META` | none | profile, optional normalized email/phone, primary registration channel, Argon2id password hash, role, separate contact verification/account state, timestamps |
| Contact uniqueness lock | `PK=UNIQUE#EMAIL#<sha256>` or `UNIQUE#PHONE#<sha256>`, `SK=CONTACT` | none | userId, createdAt; transactionally created with the user and conditionally replaced on contact change |
| OTP challenge | `PK=OTP#<userId>`, `SK=<purpose>#<channel>` | none | challenge ID, destination, HMAC OTP hash, expiry, attempt count, consumedAt, numeric TTL; purposes separate registration, login, contact-change, and password-recovery challenges |
| SMS test OTP | `PK=TESTOTP#<sha256(phone)>`, `SK=CHALLENGE` | none | challenge ID, HMAC OTP hash, encrypted resend copy, issue/resend/expiry times, attempts, numeric TTL |
| Session | `PK=SESSION#<sha256(sessionToken)>`, `SK=META` | none | sessionId, userId, token hash, CSRF hash, expiry/activity/revocation metadata, numeric TTL |
| Admin bootstrap marker | `PK=SYSTEM#AUTH`, `SK=ADMIN_BOOTSTRAP` | none | completion timestamp; conditional write makes initial role promotion one-time |
| Audit log | `PK=AUDIT#<entityType>#<entityId>`, `SK=<createdAt>#<auditId>` | `GSI2PK=AUDIT_LOGS`, `GSI2SK=<createdAt>#<auditId>`; `GSI3PK=AUDIT_ACTOR#<actorUserId>`, `GSI3SK=<createdAt>#<auditId>` | actorUserId, actorEmail, actorRole, action, entityType, entityId, sanitized before/after summaries, reason, requestId, createdAt |
| Editorial content | `PK=CONTENT#<contentType>#<contentId>`, `SK=META` | `GSI1PK=CONTENT#<contentType>`, `GSI1SK=<status>#<paddedSortOrder>#<contentId>` | contentType (`FACILITY`, `DINING_OVERVIEW`, `DINING_ITEM`, `GALLERY`, `TESTIMONIAL`, `SETTINGS`), slug, status (`DRAFT`, `PUBLISHED`, `ARCHIVED`), sortOrder, version, publishedAt, createdBy/updatedBy, image asset references |
| Editorial slug lock | `PK=UNIQUE#CONTENT_SLUG#<contentType>#<slug>`, `SK=LOCK` | none | contentType, contentId, slug, createdAt; transactionally created on create and swapped on slug change |
| Editorial asset metadata | `PK=CONTENT_ASSET#<assetId>`, `SK=META` | `GSI1PK=CONTENT_ASSET#<ownerContentType>#<ownerContentId>`, `GSI1SK=<createdAt>#<assetId>` | assetId, key (`public/content/...`), mimeType, size, altText, visibility, uploadedBy, timestamps |

Passwords are stored only as Argon2id hashes. Account OTP challenges store only an HMAC. The SMS test page stores an HMAC for verification and an AES-GCM-encrypted OTP copy for same-code resends; successful verification removes the encrypted copy and expires the record. Production access is administrator-only and restricted to the administrator's verified number. Session and CSRF tokens are stored only as SHA-256 hashes. Contact uniqueness locks store hashes of normalized email/phone values rather than duplicating raw contact data.

## Access patterns

- Browse/filter active rooms: query `GSI1` with `GSI1PK=ROOMS`, then filter status and requested features/rate in the service. No table scan.
- Room detail: base-table `GetItem`.
- Check room-night occupancy: consistent `BatchGetItem` of at most 98 nights for the room. Unprocessed keys are retried with bounded backoff; the repository returns an explicit error rather than treating incomplete results as available.
- Guest booking history: query `GSI1` with `GSI1PK=USER#<userId>`, descending by creation time. For existing accounts, set `userId` to the former subject so existing GSI owner keys remain valid; repository reads also tolerate legacy `userSub` records.
- Admin booking list: query `GSI2` with `GSI2PK=BOOKINGS`, descending by creation time.
- Payment webhook booking lookup: query `GSI3` with `GSI3PK=PAYMENT_ORDER#<orderId>`, then strongly read the booking by its primary key. Historical order lookup items let old events be acknowledged without allowing an old order to confirm a retried booking.
- Booking detail: consistent base-table `GetItem`.
- Dashboard metrics: query room and booking indexes and aggregate current service data.
- User by ID: consistent base-table `GetItem`; user by email/phone: consistent lookup of the corresponding hashed uniqueness item, then user `GetItem`.
- Registration: transactionally insert the user and locks for supplied email/phone contacts with `attribute_not_exists` conditions to prevent duplicate identities under concurrent requests. Every account has a primary email or SMS contact; its verification controls activation.
- OTP verification: transactionally condition on challenge ID, HMAC, expiry, remaining attempts, and unconsumed status while applying the user verification/password update.
- SMS test OTP: conditional writes enforce resend cooldowns and rotation; verification consumes the challenge and its encrypted resend copy. Development use is loopback-only; production use requires an authenticated administrator, while valid Indian mobile numbers are not required to be pre-verified on the admin account.
- Session lookup/revocation: consistent `GetItem`/conditional `UpdateItem` by the session token hash. Code checks `expiresAtEpoch`; TTL cleanup is not an authorization check.

## Booking atomicity and transaction limits

Dates are interpreted as UTC calendar dates (`YYYY-MM-DD`). Check-in must be after the current UTC date; checkout must be later than check-in and is not reserved as a night. A stay may have at most 98 occupied nights. Creating a pending booking (single or multi-room) and its temporary holds is one transaction: room-active `ConditionCheck` per room, booking `Put`, and one conditional reservation `Put` per room-night, at most 100 actions. Each night write permits only an absent reservation or one marked `RELEASED`. Concurrent writes to the same room-night key cannot both succeed.

Modifying a `PENDING_PAYMENT` or `CONFIRMED` booking atomically updates the booking item (conditioned on `updatedAt`), releases removed room-nights to `RELEASED`, and reserves newly added room-nights in one transaction (at most 100 actions).

After a server-verified captured payment, a transaction conditionally changes the booking from `PENDING_PAYMENT` to `CONFIRMED` and all its room-night holds from `HELD` to `ACTIVE`. The transaction also checks that the current order matches and the hold has not expired; with 98 nights it uses at most 99 actions. Failed or expired holds are never confirmed.

Expiration and cancellation conditionally change the booking and its held room nights in one transaction, setting the booking to `EXPIRED` or `CANCELLED` and the nights to `RELEASED`. Hold items deliberately do not use DynamoDB TTL: availability and checkout requests release expired holds synchronously, because TTL deletion is asynchronous. A later checkout may retry with a new order; previous order IDs are retained for event lookup, while only the current order can confirm the booking.

## Status transitions

```text
PENDING_PAYMENT -> CONFIRMED  (only after server-verified captured payment and before hold expiry)
PENDING_PAYMENT -> EXPIRED    (hold expiry)
PENDING_PAYMENT -> CANCELLED (guest or admin cancellation)
CONFIRMED -> CANCELLED       (before check-in; guest or admin)
CONFIRMED -> COMPLETED  (after check-out; admin only)
```

Payment status is stored separately: `CREATED`, `FAILED`, `CAPTURED`, or `EXPIRED`. New orders use Razorpay Payments Test Mode only, and the browser receives only the public `rzp_test_` key ID. Room prices used for display and checkout must already be explicitly stored in INR; a missing or non-INR currency is rejected rather than converted at a guessed exchange rate. Existing room records with another currency must be repriced and updated deliberately before checkout. Missing credentials fail checkout; they never bypass payment or create a confirmed booking. No live-payment, settlement, or real-money flow is implemented. Historical bookings retain their stored status and currency.

The booking item stores the provider payment ID in both `razorpayPaymentId` and `razorpayTransactionId`; the latter is the transaction identifier shown to guests and administrators. To backfill older records that have `razorpayPaymentId` but lack `razorpayTransactionId`, run `node server/scripts/backfill-razorpay-transaction-ids.js` for a dry run, then add `--apply` to write the missing attribute. The update is conditional and never overwrites an existing transaction ID.

## Existing-account migration

The profile importer preserves the former subject as `userId`, imports only profile fields, assigns `GUEST`, clears verification, and sets `PASSWORD_RESET_REQUIRED`. It never imports a password. Users must complete the normal email reset and fresh verification flow; optional phone values must be valid Indian mobile numbers. The importer is safe to rerun for records already imported in this state and stops on conflicting identity data. It does not update or delete bookings.

## Editorial content lifecycle, caching, and migration

- **Access patterns**: Public content endpoints query `GSI1` with `GSI1PK=CONTENT#<contentType>` and `begins_with(GSI1SK, "PUBLISHED#")`, never a table `Scan`. Slug lookups read `PK=UNIQUE#CONTENT_SLUG#<contentType>#<slug>`, `SK=LOCK` and then `GetItem` on the content item. Admin lists support `type`, `status`, `limit`, and cursor pagination.
- **Lifecycle**: `DRAFT -> PUBLISHED` (requires valid required fields and image assets), `PUBLISHED -> DRAFT` (unpublish), `DRAFT/PUBLISHED -> ARCHIVED` (soft delete), `ARCHIVED -> DRAFT` (restore). Updates and transitions enforce optimistic concurrency (`version` / `updatedAt`) and return `409 CONTENT_CONFLICT` on stale writes.
- **Caching**: Public endpoints use a bounded in-process cache (`publicContentCache`) with `Cache-Control: public, max-age=60, stale-while-revalidate=300`, `ETag`, `Last-Modified`, and `304 Not Modified` support. Mutations immediately invalidate the cache in the same process. Multi-instance deployments require a shared cache/invalidation backend (e.g. Redis) or rely on the short 60s TTL.
- **Migration**: `npm run content:migrate --prefix server` idempotently seeds fixture content into `DRAFT` (or `PUBLISHED` with `--publish`), supports `--dry-run` and `--overwrite`, and skips existing items by default. `MemoryRepository` seeds the same editorial items in development when `seedContent=true`.
