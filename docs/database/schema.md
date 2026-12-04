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
| Room | `PK=ROOM#<roomId>`, `SK=META` | `GSI1PK=ROOMS`, `GSI1SK=ACTIVE#<roomId>` or `ARCHIVED#<roomId>` | room fields, status, timestamps, S3 image keys/metadata |
| Booking | `PK=BOOKING#<bookingId>`, `SK=META` | `GSI1PK=USER#<cognitoSub>`, `GSI1SK=<createdAt>#<bookingId>`; `GSI2PK=BOOKINGS`, `GSI2SK=<createdAt>#<bookingId>` | guest snapshot, room snapshot, dates, per-night historical price, total, status, occupied-night list |
| Room-night reservation | `PK=ROOM#<roomId>`, `SK=NIGHT#YYYY-MM-DD` | none | bookingId, `status=ACTIVE` or `RELEASED`, update time |

Guest profiles and authentication credentials live in Cognito; passwords are never stored in DynamoDB. Guest contact details copied into a booking are a historical booking snapshot.

## Access patterns

- Browse/filter active rooms: query `GSI1` with `GSI1PK=ROOMS`, then filter status and requested features/rate in the service. No table scan.
- Room detail: base-table `GetItem`.
- Check room-night occupancy: consistent `BatchGetItem` of at most 98 nights for the room. Unprocessed keys are retried with bounded backoff; the repository returns an explicit error rather than treating incomplete results as available.
- Guest booking history: query `GSI1` with `GSI1PK=USER#<sub>`, descending by creation time.
- Admin booking list: query `GSI2` with `GSI2PK=BOOKINGS`, descending by creation time.
- Booking detail: consistent base-table `GetItem`.
- Dashboard metrics: query room and booking indexes and aggregate current service data.

## Booking atomicity and transaction limits

Dates are interpreted as UTC calendar dates (`YYYY-MM-DD`). Check-in must be after the current UTC date; checkout must be later than check-in and is not reserved as a night. A stay may have at most 98 occupied nights. A creation transaction contains a room-active `ConditionCheck`, a booking `Put`, and one conditional reservation `Put` per night: at most 100 actions. Each night write permits only an absent reservation or one marked `RELEASED`. Concurrent writes to the same room-night key cannot both succeed.

Cancellation conditionally changes the booking and all its room-night records to `CANCELLED` / `RELEASED` in one transaction. The historical booking remains. Repeating cancellation after the record is already cancelled returns the existing booking. A cancelled room-night key may be reused, while the booking snapshot preserves history.

## Status transitions

```text
CONFIRMED -> CANCELLED  (before check-in; guest or admin)
CONFIRMED -> COMPLETED  (after check-out; admin only)
```

Reservations are created as `CONFIRMED` immediately because there is no payment or manual approval flow. `PENDING` is not created by this implementation. A status is never advanced from cancelled or completed.
