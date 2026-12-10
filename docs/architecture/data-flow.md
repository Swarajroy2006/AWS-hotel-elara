# Data Flow and Booking Lifecycle

## Room discovery

1. Guest browser requests `GET /api/rooms` with optional category, guest, price, bed, amenity and sorting filters.
2. Express validates query parameters.
3. Room service reads active room items through the repository.
4. Repository queries DynamoDB `GSI1` using the room-catalog partition.
5. If a date window was supplied, the service checks room-night reservation items.
6. The API returns room details and safe image URLs. Browser does not receive storage credentials.

## Availability model

Each occupied night has a reservation item:
- Partition key: `PK=ROOM#<roomId>`
- Sort key: `SK=NIGHT#YYYY-MM-DD`
- Status: `HELD`, `ACTIVE`, or `RELEASED`

Check-in night is included; checkout date is excluded. Active reservation items block availability. An unexpired held night also blocks availability. Expired held records are released synchronously by the application before availability decisions.

## Booking creation and payment

1. Guest submits a room/date/guest selection.
2. Express validates input and computes price from stored INR room rates and configured pricing rules.
3. Backend creates a Razorpay Test Mode order.
4. A DynamoDB transaction writes the `PENDING_PAYMENT` booking and conditional room-night holds.
5. Client completes Razorpay Standard Checkout in Test Mode.
6. Client callback is not trusted as proof of payment.
7. Server verifies signature and fetches payment state from Razorpay, then checks order ID, stored amount, currency and booking.
8. A DynamoDB transaction changes booking to `CONFIRMED` and room-night items from `HELD` to `ACTIVE`.
9. Failed/expired/cancelled pending bookings release room nights.

## Guest account

Registration creates a GUEST account and contact uniqueness locks. The selected primary contact is verified using OTP before account activation. Session values are random opaque tokens; only their hash is stored. Each authenticated request reloads account role and state from DynamoDB.

## Admin operations

Admin API calls require an active session and server-side ADMIN role. Room updates use optimistic concurrency. Booking cancellation/completion are constrained by allowed state transitions and recorded through audit mechanisms where implemented.

## Editorial content

Admin creates content in DRAFT. Publish validates required fields and assets, then marks PUBLISHED. Public endpoints return published content only. Unpublish and archive remove content from public queries; restore returns archived content to DRAFT.

## Elaryn chatbot branch

1. Widget posts text and a random session identifier to Express.
2. Express validates request, checks origin and rate limit, attaches whether the requester has a guest session, and signs a Lex V2 Runtime request.
3. Lex manages intent recognition and slots.
4. Lambda queries active rooms, room-night reservations and published facilities.
5. Lambda returns a conversational payload through Lex session attributes.
6. Express correlates the response to the current turn and returns supported fields to React.
7. Booking/account/payment actions remain on secure website APIs.
