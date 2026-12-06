import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { getNights } from '../utils/dates.js';
import {
  assertS3Configured,
  deleteRoomImage,
  getPublicAssetUrl,
  getRoomImageUrl,
  publicAssetCategoryForFilename,
  uploadRoomImage,
} from './s3-service.js';
import { environment } from '../config/environment.js';
import { normalizeRoomPrice } from '../utils/currency.js';
import {
  sendBookingCancellation,
  sendBookingConfirmation,
  sendBookingStatusUpdate,
} from './email-service.js';

const MAX_GUESTS = 12;

async function notifySafely(sender, message) {
  try {
    return await sender(message);
  } catch (error) {
    console.warn('Booking email notification failed.', {
      code: error?.code,
      name: error?.name,
    });
    return null;
  }
}

function bookingEmailMessage(booking) {
  return {
    to: booking.guest?.email,
    firstName: booking.guest?.firstName,
    booking,
  };
}

function roomInput(data) {
  return {
    name: data.name.trim(),
    category: data.category.trim(),
    tagline: data.tagline?.trim() || '',
    description: data.description.trim(),
    pricePerNight: data.pricePerNight,
    currency: 'INR',
    maxOccupancy: data.maxOccupancy,
    bedType: data.bedType.trim(),
    numberOfBeds: data.numberOfBeds,
    roomSizeSqFt: data.roomSizeSqFt,
    roomSizeLabel: data.roomSizeLabel?.trim() || `${data.roomSizeSqFt} sq ft`,
    floor: data.floor?.trim() || '',
    view: data.view?.trim() || '',
    amenities: data.amenities || [],
    features: data.features || [],
    featured: Boolean(data.featured),
  };
}

async function presentLegacyRoomImage(imageUrl) {
  const match = typeof imageUrl === 'string' && imageUrl.match(/^\/images\/([^/]+)$/);
  if (!match || !environment.aws.region || !environment.s3.bucketName) return imageUrl || null;
  const filename = match[1];
  return getPublicAssetUrl({
    category: publicAssetCategoryForFilename(filename),
    version: environment.s3.publicAssetVersion,
    filename,
  });
}

async function presentRoom(room, { admin = false } = {}) {
  const pricedRoom = normalizeRoomPrice(room);
  const cloudImages = await Promise.all(
    (pricedRoom.images || []).map(async (image) => ({
      ...image,
      url: await getRoomImageUrl(image),
    }))
  );
  const [mainImage, legacyGallery] = await Promise.all([
    presentLegacyRoomImage(pricedRoom.mainImage),
    Promise.all((pricedRoom.gallery || []).map(presentLegacyRoomImage)),
  ]);
  const gallery = cloudImages.length
    ? [...legacyGallery, ...cloudImages.map((image) => image.url)]
    : legacyGallery;
  return {
    ...pricedRoom,
    mainImage: cloudImages[0]?.url || mainImage,
    gallery,
    ...(admin ? { images: cloudImages } : { images: undefined }),
  };
}

export async function listRooms(repository, filters = {}) {
  const rooms = (await repository.listRooms()).map(normalizeRoomPrice);
  let items = rooms.filter((room) => room.status === 'ACTIVE');
  if (filters.category && filters.category !== 'All Suites & Rooms') {
    items = items.filter((room) => room.category === filters.category);
  }
  if (filters.guests) items = items.filter((room) => room.maxOccupancy >= Number(filters.guests));
  if (filters.maxPrice) items = items.filter((room) => room.pricePerNight <= Number(filters.maxPrice));
  if (filters.bedType && filters.bedType !== 'All Bed Types') {
    items = items.filter((room) => room.bedType === filters.bedType);
  }
  if (filters.amenities?.length) {
    items = items.filter((room) => filters.amenities.every((amenity) => room.amenities.includes(amenity)));
  }
  if (filters.checkIn && filters.checkOut) {
    const nights = getNights(filters.checkIn, filters.checkOut);
    const reservations = await Promise.all(
      items.map((room) => repository.getReservations(room.roomId, nights))
    );
    items = items.filter((_, index) => !reservations[index].some((item) => item.status === 'ACTIVE'));
  }
  if (filters.sortBy === 'price-asc') items.sort((a, b) => a.pricePerNight - b.pricePerNight);
  if (filters.sortBy === 'price-desc') items.sort((a, b) => b.pricePerNight - a.pricePerNight);
  if (filters.sortBy === 'size-desc') items.sort((a, b) => b.roomSizeSqFt - a.roomSizeSqFt);
  if (filters.sortBy === 'featured') items.sort((a, b) => Number(b.featured) - Number(a.featured));
  return Promise.all(items.map((room) => presentRoom(room)));
}

export async function getRoom(repository, roomId, { admin = false } = {}) {
  const storedRoom = await repository.getRoom(roomId);
  if (!storedRoom || (!admin && storedRoom.status !== 'ACTIVE')) {
    throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  }
  return presentRoom(storedRoom, { admin });
}

export async function getAvailability(repository, { roomId, checkIn, checkOut, guests }) {
  const nights = getNights(checkIn, checkOut);
  const room = await repository.getRoom(roomId);
  if (!room || room.status !== 'ACTIVE') throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  if (guests && Number(guests) > room.maxOccupancy) {
    return { available: false, reason: 'CAPACITY_EXCEEDED' };
  }
  const reservations = await repository.getReservations(roomId, nights);
  return {
    available: !reservations.some((reservation) => reservation.status === 'ACTIVE'),
    checkIn,
    checkOut,
    nights: nights.length,
  };
}

export async function createRoom(repository, data) {
  const input = roomInput(data);
  const generatedId = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const roomId = data.roomId || (generatedId || `room-${randomUUID()}`);
  const now = new Date().toISOString();
  const room = {
    ...input,
    roomId,
    mainImage: data.mainImage || null,
    gallery: data.gallery || [],
    images: [],
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };
  return presentRoom(await repository.saveRoom(room, { create: true }), { admin: true });
}

export async function updateRoom(repository, roomId, data) {
  const current = await repository.getRoom(roomId);
  if (!current) throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  if (current.status !== 'ACTIVE') {
    throw new AppError(409, 'Archived rooms cannot be edited.', 'ROOM_ARCHIVED');
  }
  const room = {
    ...current,
    ...roomInput(data),
    updatedAt: new Date().toISOString(),
  };
  return presentRoom(
    await repository.saveRoom(room, { expectedUpdatedAt: current.updatedAt }),
    { admin: true }
  );
}

export async function archiveRoom(repository, roomId) {
  const current = await repository.getRoom(roomId);
  if (!current) throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  if (current.status === 'ARCHIVED') return presentRoom(current, { admin: true });
  const room = {
    ...current,
    status: 'ARCHIVED',
    updatedAt: new Date().toISOString(),
  };
  return presentRoom(
    await repository.saveRoom(room, { expectedUpdatedAt: current.updatedAt }),
    { admin: true }
  );
}

export async function setRoomStatus(repository, roomId, status) {
  const current = await repository.getRoom(roomId);
  if (!current) throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  if (current.status === status) return presentRoom(current, { admin: true });
  const room = {
    ...current,
    status,
    updatedAt: new Date().toISOString(),
  };
  return presentRoom(
    await repository.saveRoom(room, { expectedUpdatedAt: current.updatedAt }),
    { admin: true }
  );
}

export async function addRoomImage(repository, roomId, file, uploadedBy) {
  const room = await repository.getRoom(roomId);
  if (!room || room.status !== 'ACTIVE') throw new AppError(404, 'Active room not found.', 'ROOM_NOT_FOUND');
  const image = await uploadRoomImage(roomId, file, uploadedBy);
  try {
    return presentRoom(await repository.addRoomImage(roomId, image), { admin: true });
  } catch (metadataError) {
    try {
      await deleteRoomImage(image.key);
    } catch (cleanupError) {
      console.error('Room image upload metadata failed and S3 cleanup also failed.', {
        key: image.key,
        metadataError,
        cleanupError,
      });
      throw new AppError(
        500,
        'The image could not be attached to the room and may require storage cleanup.',
        'IMAGE_CLEANUP_FAILED'
      );
    }
    throw metadataError;
  }
}

export async function removeRoomImage(repository, roomId, key) {
  const room = await repository.getRoom(roomId);
  if (!room) throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  const image = (room.images || []).find((item) => item.key === key);
  if (!image) {
    throw new AppError(404, 'Room image not found.', 'ROOM_IMAGE_NOT_FOUND');
  }
  assertS3Configured();
  const references = (await repository.listRooms())
    .flatMap((listedRoom) => listedRoom.images || [])
    .filter((listedImage) => listedImage.key === key);
  if (references.length > 1) {
    throw new AppError(409, 'This image is shared by multiple rooms and cannot be deleted here.', 'SHARED_ASSET');
  }
  await repository.removeRoomImage(roomId, key);
  try {
    await deleteRoomImage(key);
  } catch (error) {
    console.error('Room image reference was removed, but the S3 object could not be deleted.', {
      key,
      code: error?.code,
      name: error?.name,
    });
    throw error;
  }
  return { deleted: true };
}

export async function createBooking(
  repository,
  { roomId, checkIn, checkOut, guests, userId, userSub, profile },
  { emailSender = sendBookingConfirmation } = {}
) {
  const nights = getNights(checkIn, checkOut);
  const storedRoom = await repository.getRoom(roomId);
  if (!storedRoom || storedRoom.status !== 'ACTIVE') throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  const room = normalizeRoomPrice(storedRoom);
  const guestCount = Number(guests);
  if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > Math.min(room.maxOccupancy, MAX_GUESTS)) {
    throw new AppError(400, 'Guest count exceeds this room capacity.', 'INVALID_GUEST_COUNT');
  }
  const reservations = await repository.getReservations(roomId, nights);
  if (reservations.some((reservation) => reservation.status === 'ACTIVE')) {
    throw new AppError(409, 'The room is no longer available for these dates.', 'ROOM_UNAVAILABLE');
  }
  const createdAt = new Date().toISOString();
  const booking = {
    bookingId: randomUUID(),
    userId: userId || userSub,
    guest: {
      email: profile?.email || '',
      firstName: profile?.firstName || '',
      lastName: profile?.lastName || '',
    },
    roomId,
    roomName: room.name,
    roomCategory: room.category,
    checkIn,
    checkOut,
    nights,
    guestCount,
    pricePerNight: room.pricePerNight,
    totalPrice: room.pricePerNight * nights.length,
    currency: 'INR',
    status: 'CONFIRMED',
    createdAt,
    updatedAt: createdAt,
  };
  const created = await repository.createBooking(booking, nights);
  await notifySafely(emailSender, bookingEmailMessage(created));
  return created;
}

export async function listBookings(repository, options) {
  return repository.listBookings(options);
}

export async function getGuestBooking(repository, bookingId, userSub) {
  const booking = await repository.getBooking(bookingId);
  if (!booking || (booking.userId || booking.userSub) !== userSub) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  return booking;
}

export async function cancelBooking(
  repository,
  bookingId,
  userSub,
  { admin = false, emailSender = sendBookingCancellation } = {}
) {
  const booking = await repository.getBooking(bookingId);
  if (!booking || (!admin && (booking.userId || booking.userSub) !== userSub)) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  if (booking.status === 'CANCELLED') return booking;
  if (booking.status !== 'CONFIRMED') {
    throw new AppError(409, 'This booking cannot be cancelled.', 'INVALID_BOOKING_TRANSITION');
  }
  if (booking.checkIn <= new Date().toISOString().slice(0, 10)) {
    throw new AppError(409, 'A stay that has started cannot be cancelled online.', 'CANCELLATION_CLOSED');
  }
  try {
    const cancelled = await repository.cancelBooking(
      bookingId,
      booking.nights.map((date) => ({ roomId: booking.roomId, date }))
    );
    await notifySafely(emailSender, bookingEmailMessage(cancelled));
    return cancelled;
  } catch (error) {
    if (error.code !== 'BOOKING_CONFLICT') throw error;
    const latest = await repository.getBooking(bookingId);
    if (latest?.status === 'CANCELLED') return latest;
    throw error;
  }
}

export async function updateAdminBooking(
  repository,
  bookingId,
  status,
  { cancellationEmailSender = sendBookingCancellation, statusEmailSender = sendBookingStatusUpdate } = {}
) {
  const booking = await repository.getBooking(bookingId);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  if (status === 'CANCELLED') {
    return cancelBooking(repository, bookingId, null, {
      admin: true,
      emailSender: cancellationEmailSender,
    });
  }
  if (status !== 'COMPLETED') {
    throw new AppError(400, 'Administrators may mark confirmed stays completed or cancel them.', 'INVALID_BOOKING_STATUS');
  }
  if (booking.checkOut > new Date().toISOString().slice(0, 10)) {
    throw new AppError(409, 'A booking cannot be completed before check-out.', 'STAY_NOT_COMPLETED');
  }
  const updated = await repository.setBookingStatus(bookingId, status);
  await notifySafely(statusEmailSender, {
    ...bookingEmailMessage(updated),
    status,
  });
  return updated;
}

export async function getDashboardStats(repository) {
  const [rooms, bookings] = await Promise.all([
    repository.listRooms(),
    repository.listBookings({ limit: 10000 }),
  ]);
  const activeRooms = rooms.filter((room) => room.status === 'ACTIVE');
  const today = new Date().toISOString().slice(0, 10);
  const occupiedRoomIds = new Set(
    bookings
      .filter(
        (booking) =>
          booking.status === 'CONFIRMED' &&
          booking.checkIn <= today &&
          booking.checkOut > today
      )
      .map((booking) => booking.roomId)
  );
  const byStatus = (status) => bookings.filter((booking) => booking.status === status).length;
  return {
    totalRooms: activeRooms.length,
    occupiedRooms: activeRooms.filter((room) => occupiedRoomIds.has(room.roomId)).length,
    availableRooms: activeRooms.filter((room) => !occupiedRoomIds.has(room.roomId)).length,
    totalBookings: bookings.length,
    confirmedBookings: byStatus('CONFIRMED'),
    cancelledBookings: byStatus('CANCELLED'),
    completedBookings: byStatus('COMPLETED'),
    pendingBookings: byStatus('PENDING'),
    recentBookings: bookings.slice(0, 8),
    paymentProcessing: false,
  };
}
