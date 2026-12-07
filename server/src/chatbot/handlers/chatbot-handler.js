import { listBookings, listRooms } from '../../services/hotel-service.js';
import { quoteBooking } from '../../services/booking-payment-service.js';
import { getPublicFacilities } from '../../services/content-service.js';
import { roomListQuerySchema } from '../../validators/schemas.js';
import { getNights } from '../../utils/dates.js';
import { AppError } from '../../utils/app-error.js';
import { HOTEL_PROFILE } from '../config/hotel-profile.js';

function slotValue(slots, name) {
  const value = slots?.[name]?.value;
  return value?.interpretedValue
    || value?.originalValue
    || value?.resolvedValues?.[0]
    || null;
}

function formatInr(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Price available on request';
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function roomCard(room, quote = null) {
  return {
    roomId: room.roomId,
    name: room.name,
    category: room.category,
    bedType: room.bedType,
    pricePerNight: room.pricePerNight,
    currency: room.currency || 'INR',
    maxOccupancy: room.maxOccupancy,
    priceLabel: `${formatInr(room.pricePerNight)} per night`,
    ...(quote ? {
      nightCount: quote.nightCount,
      totalAmount: quote.pricing.totalAmount,
      totalLabel: formatInr(quote.pricing.totalAmount),
      taxAmount: quote.pricing.taxAmount,
      serviceFeeAmount: quote.pricing.serviceFeeAmount,
      cancellationSummary: quote.cancellationPolicy.summary,
    } : {}),
  };
}

function bookingCard(booking) {
  return {
    bookingId: booking.bookingId,
    status: booking.status,
    paymentStatus: booking.paymentStatus || booking.payment?.status || 'UNKNOWN',
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    total: formatInr(booking.pricing?.totalAmount ?? booking.totalPrice),
  };
}

function response(message, intent, extra = {}) {
  return {
    message,
    intent: intent || 'FallbackIntent',
    authenticated: Boolean(extra.authenticated),
    ...extra,
  };
}

function getLexMessage(lexResponse) {
  return (lexResponse.messages || [])
    .map((item) => item.content)
    .filter(Boolean)
    .join('\n');
}

function validateNumericSlots({ guests, maxPrice }) {
  if (guests !== null) {
    const parsed = Number(guests);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 12) {
      return 'Please enter a guest count between 1 and 12.';
    }
  }
  if (maxPrice !== null) {
    const parsed = Number(maxPrice);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 200000) {
      return 'Please enter a nightly budget greater than ₹0 and no more than ₹2,00,000.';
    }
  }
  return null;
}

async function findRooms(repository, slots) {
  const checkIn = slotValue(slots, 'CheckInDate');
  const checkOut = slotValue(slots, 'CheckOutDate');
  const guests = slotValue(slots, 'NumberOfGuests');
  const category = slotValue(slots, 'RoomCategory');
  const bedType = slotValue(slots, 'BedType');
  const maxPrice = slotValue(slots, 'MaxBudget');

  const numericError = validateNumericSlots({ guests, maxPrice });
  if (numericError) return { rooms: [], message: numericError };

  if (Boolean(checkIn) !== Boolean(checkOut)) {
    return {
      rooms: [],
      message: 'Please provide both your check-in and check-out dates so I can check availability.',
    };
  }

  if (checkIn && checkOut) {
    try {
      getNights(checkIn, checkOut);
    } catch (error) {
      if (error instanceof AppError) {
        return { rooms: [], message: error.message };
      }
      throw error;
    }
  }

  const filters = {};
  if (category) filters.category = category;
  if (bedType) filters.bedType = bedType;
  if (guests) filters.guests = Number(guests);
  if (maxPrice) filters.maxPrice = Number(maxPrice);
  const validated = roomListQuerySchema.safeParse(filters);
  if (!validated.success) {
    return { rooms: [], message: 'Please check your room preferences and try again.' };
  }

  const candidates = await listRooms(repository, { ...validated.data, sortBy: 'price-asc' });
  if (!checkIn || !checkOut) {
    return { rooms: candidates.slice(0, 5).map((room) => roomCard(room)), checkIn, checkOut };
  }

  // The quote service checks both active reservations and non-expired holds.
  // The public room-list date filter only removes active reservations.
  const evaluated = await Promise.all(candidates.map(async (room) => {
    try {
      const quote = await quoteBooking(repository, {
        roomId: room.roomId,
        checkIn,
        checkOut,
        guests: Number(guests || 1),
      });
      return quote.available ? { room, quote } : null;
    } catch (error) {
      if (error instanceof AppError && ['INVALID_GUEST_COUNT', 'ROOM_NOT_FOUND'].includes(error.code)) {
        return null;
      }
      if (error instanceof AppError && ['INVALID_DATES', 'CHECK_IN_NOT_FUTURE', 'INVALID_DATE_RANGE', 'STAY_TOO_LONG'].includes(error.code)) {
        return { error };
      }
      throw error;
    }
  }));

  const dateError = evaluated.find((item) => item?.error)?.error;
  if (dateError) return { rooms: [], message: dateError.message };

  return {
    rooms: evaluated
      .filter(Boolean)
      .slice(0, 5)
      .map(({ room, quote }) => roomCard(room, quote)),
    checkIn,
    checkOut,
  };
}

async function roomSearchReply(repository, slots, intent, isReservation = false) {
  const result = await findRooms(repository, slots);
  if (result.message) return response(result.message, intent);
  if (!result.rooms.length) {
    return response(
      result.checkIn
        ? 'I could not find an available active room matching those dates and preferences. Try different dates or another room category.'
        : 'I could not find an active room matching those preferences. Try another category, bed type, guest count, or nightly budget.',
      intent,
      { rooms: [] }
    );
  }

  const intro = result.checkIn
    ? `I found ${result.rooms.length} room option(s) available for ${result.checkIn} to ${result.checkOut}. Each card shows the current quote for that room.`
    : 'Here are matching active rooms from the current Hotel Elara inventory. Availability is date-specific, so share your dates for a confirmed availability check.';
  const suffix = isReservation
    ? ' Select a room to continue on the Hotel Elara website. Sign in there, review the quote again, and confirm before a reservation is created.'
    : ' Final totals can change until confirmed and are recalculated by the booking API at checkout.';
  return response(`${intro} ${suffix}`, intent, { rooms: result.rooms });
}

export async function fulfillChatIntent({ repository, user, lexResponse, paymentMode = 'test' }) {
  const intent = lexResponse.sessionState?.intent;
  const intentName = intent?.name || 'FallbackIntent';
  const slots = intent?.slots || {};
  const lexMessage = getLexMessage(lexResponse);
  const authenticated = Boolean(user);

  if (lexResponse.sessionState?.dialogAction?.type === 'ElicitSlot') {
    return response(lexMessage || 'I need one more detail to help with that.', intentName, { authenticated });
  }

  switch (intentName) {
    case 'GreetingIntent':
      return response(
        `Welcome to ${HOTEL_PROFILE.name}. I can help you explore rooms, check availability, compare rates, and find hotel information. What would you like to do?`,
        intentName,
        { authenticated, suggestions: ['Show me rooms', 'Check room availability', 'Room prices', 'Hotel facilities'] }
      );

    case 'RoomDiscoveryIntent':
    case 'RoomAvailabilityIntent':
      return roomSearchReply(repository, slots, intentName);

    case 'RoomPriceIntent':
      return roomSearchReply(repository, slots, intentName);

    case 'ReservationIntent':
      return roomSearchReply(repository, slots, intentName, true);

    case 'BookingManagementIntent': {
      if (!authenticated) {
        return response('Please sign in to your Hotel Elara guest account first. I can only show bookings belonging to the signed-in guest.', intentName, {
          authenticated,
          requiresLogin: true,
        });
      }
      const bookings = await listBookings(repository, { userId: user.userId });
      const action = String(slotValue(slots, 'BookingAction') || '').toLowerCase();
      const nextStep = {
        view: 'These are the bookings linked to your signed-in guest account.',
        modify: 'Choose the booking in Guest Account and submit a change request there. The booking API will validate dates, room availability, and owner access.',
        cancel: 'Choose the booking in Guest Account and confirm cancellation there. The booking API will apply the current cancellation policy.',
        invoice: 'Open the booking in Guest Account to view or download its invoice. Invoice access is verified by the booking API.',
        payment: 'Open the pending booking in Guest Account to retry its Razorpay Test Mode payment through the secure checkout.',
      }[action] || 'These are the bookings associated with your signed-in guest account. Choose a booking in Guest Account for changes, invoices, cancellations, or payment retries; the existing API verifies ownership and applies the current policy.';
      return response(
        bookings.length
          ? nextStep
          : 'I could not find any bookings in your signed-in guest account.',
        intentName,
        { authenticated, bookings: bookings.slice(0, 10).map(bookingCard), bookingAction: action || null }
      );
    }

    case 'BookingCancellationIntent': {
      if (!authenticated) {
        return response('Please sign in to your Hotel Elara guest account before managing a reservation.', intentName, {
          authenticated,
          requiresLogin: true,
        });
      }
      const bookings = await listBookings(repository, { userId: user.userId });
      return response(
        'I will not cancel a reservation from a chat message. Choose your booking in Guest Account and confirm the cancellation there; the booking service will enforce the current cancellation policy.',
        intentName,
        { authenticated, bookings: bookings.slice(0, 10).map(bookingCard) }
      );
    }

    case 'HotelFacilitiesIntent': {
      const published = await getPublicFacilities(repository);
      const facilities = published.payload?.facilities || [];
      const topic = String(slotValue(slots, 'FacilityTopic') || '').toLowerCase();
      const matches = topic
        ? facilities.filter((item) => `${item.name} ${item.category} ${item.summary}`.toLowerCase().includes(topic))
        : facilities;
      if (!matches.length) {
        return response(
          'I do not have a published facility entry for that topic yet. Please contact the concierge for the latest information.',
          intentName,
          { authenticated }
        );
      }
      // Only use the CMS name and summary here. Development seed hours are not verified live operating hours.
      const items = matches.slice(0, 8).map((item) => ({
        name: item.name,
        summary: item.summary,
      }));
      const details = items.map((item) => `${item.name}: ${item.summary}`).join('\n');
      return response(details, intentName, { authenticated, facilities: items });
    }

    case 'HotelInformationIntent': {
      const topic = String(slotValue(slots, 'HotelTopic') || '').toLowerCase();
      if (topic === 'location') {
        return response(`${HOTEL_PROFILE.name} is located at ${HOTEL_PROFILE.address}.`, intentName, { authenticated });
      }
      if (topic === 'contact') {
        return response(`You can reach the Hotel Elara concierge at ${HOTEL_PROFILE.phone} or ${HOTEL_PROFILE.email}.`, intentName, { authenticated });
      }
      if (topic === 'checkinout') {
        return response(`Check-in is from ${HOTEL_PROFILE.checkIn}; check-out is by ${HOTEL_PROFILE.checkOut}.`, intentName, { authenticated });
      }
      if (topic === 'frontdesk') {
        return response(`The Hotel Elara front desk is available ${HOTEL_PROFILE.frontDesk}.`, intentName, { authenticated });
      }
      return response(
        `${HOTEL_PROFILE.name} — ${HOTEL_PROFILE.address}. Check-in ${HOTEL_PROFILE.checkIn}; check-out ${HOTEL_PROFILE.checkOut}. Front desk: ${HOTEL_PROFILE.frontDesk}. Contact: ${HOTEL_PROFILE.phone} or ${HOTEL_PROFILE.email}.`,
        intentName,
        { authenticated }
      );
    }

    case 'PaymentHelpIntent':
      return response(
        `Hotel Elara checkout is configured for Razorpay Test Mode only. Do not share card numbers, CVVs, UPI PINs, passwords, or one-time passwords in this chat. Continue payment only through the secure checkout presented by the Hotel Elara website. Current payment mode: ${paymentMode}.`,
        intentName,
        { authenticated }
      );

    case 'SupportContactIntent':
      return response(
        `For a member of the concierge team, call ${HOTEL_PROFILE.phone} or email ${HOTEL_PROFILE.email}. Hotel Elara is at ${HOTEL_PROFILE.address}.`,
        intentName,
        { authenticated }
      );

    default:
      return response(
        'I can help with rooms, availability, nightly rates, reservations, guest bookings, facilities, and hotel information. Please tell me what you need.',
        intentName,
        { authenticated, suggestions: ['Show me rooms', 'Check room availability', 'Manage my booking', 'Contact the concierge'] }
      );
  }
}
