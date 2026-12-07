/**
 * Centralized application route definitions.
 * Public, authentication, guest portal, and admin foundation routes.
 */
export const ROUTES = {
  HOME: '/',
  ROOMS: '/rooms',
  ROOM_DETAILS: '/rooms/:roomId',
  getRoomDetails: (roomId) => `/rooms/${roomId}`,
  FACILITIES: '/facilities',
  DINING: '/dining',
  ABOUT: '/about',
  CONTACT: '/contact',
  LOGIN: '/login',
  ADMIN_LOGIN: '/admin/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  TEST_OTP: '/testotp',
  TEST_EMAIL_OTP: '/test-email-otp',
  GUEST_ACCOUNT: '/account',
  ADMIN_DASHBOARD: '/admin',
  ADMIN_ROOMS: '/admin/rooms',
  ADMIN_PAYMENTS: '/admin/payments',
  ADMIN_BOOKINGS: '/admin/bookings',
  ADMIN_BOOKING_DETAIL: '/admin/bookings/:bookingId',
  getAdminBookingDetail: (bookingId) => `/admin/bookings/${encodeURIComponent(bookingId)}`,
  ADMIN_AVAILABILITY: '/admin/availability',
  ADMIN_REPORTS: '/admin/reports',
  ADMIN_GUESTS: '/admin/guests',
  ADMIN_GUEST_DETAIL: '/admin/guests/:userId',
  getAdminGuestDetail: (userId) => `/admin/guests/${encodeURIComponent(userId)}`,
  ADMIN_AUDIT_LOGS: '/admin/audit-logs',
  ADMIN_OPERATIONS: '/admin/operations',
  ADMIN_CONTENT: '/admin/content',
  ADMIN_CONTENT_FACILITIES: '/admin/content/facilities',
  ADMIN_CONTENT_DINING: '/admin/content/dining',
  ADMIN_CONTENT_GALLERY: '/admin/content/gallery',
  ADMIN_CONTENT_TESTIMONIALS: '/admin/content/testimonials',
  ADMIN_CONTENT_SETTINGS: '/admin/content/settings',
};

export const PUBLIC_NAV_LINKS = [
  { label: 'Home', to: ROUTES.HOME },
  { label: 'Rooms', to: ROUTES.ROOMS },
  { label: 'Facilities', to: ROUTES.FACILITIES },
  { label: 'Dining', to: ROUTES.DINING },
  { label: 'About', to: ROUTES.ABOUT },
  { label: 'Contact', to: ROUTES.CONTACT },
];

