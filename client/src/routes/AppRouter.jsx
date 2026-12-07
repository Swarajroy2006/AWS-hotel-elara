import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { ROUTES } from '../constants/routes.js';
import PublicLayout from '../layouts/PublicLayout.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import AdminLayout from '../layouts/AdminLayout.jsx';
import GuestLayout from '../layouts/GuestLayout.jsx';
import { ProtectedRoute } from './ProtectedRoute.jsx';

import HomePage from '../pages/public/HomePage.jsx';
import RoomsPage from '../pages/public/RoomsPage.jsx';
import RoomDetailsPage from '../pages/public/RoomDetailsPage.jsx';
import FacilitiesPage from '../pages/public/FacilitiesPage.jsx';
import DiningPage from '../pages/public/DiningPage.jsx';
import AboutPage from '../pages/public/AboutPage.jsx';
import ContactPage from '../pages/public/ContactPage.jsx';
import NotFoundPage from '../pages/public/NotFoundPage.jsx';
import TestEmailOtpPage from '../pages/public/TestEmailOtpPage.jsx';

import LoginPage from '../pages/auth/LoginPage.jsx';
import RegisterPage from '../pages/auth/RegisterPage.jsx';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage.jsx';
import TestOtpPage from '../pages/public/TestOtpPage.jsx';

import AdminDashboardPage from '../pages/admin/AdminDashboardPage.jsx';
import AdminRoomsPage from '../pages/admin/AdminRoomsPage.jsx';
import AdminTestPaymentsPage from '../pages/admin/AdminTestPaymentsPage.jsx';
import AdminBookingsPage from '../pages/admin/AdminBookingsPage.jsx';
import AdminBookingDetailPage from '../pages/admin/AdminBookingDetailPage.jsx';
import AdminAvailabilityPage from '../pages/admin/AdminAvailabilityPage.jsx';
import AdminReportsPage from '../pages/admin/AdminReportsPage.jsx';
import AdminGuestsPage from '../pages/admin/AdminGuestsPage.jsx';
import AdminGuestDetailPage from '../pages/admin/AdminGuestDetailPage.jsx';
import AdminAuditLogsPage from '../pages/admin/AdminAuditLogsPage.jsx';
import AdminOperationsPage from '../pages/admin/AdminOperationsPage.jsx';
import AdminContentPage from '../pages/admin/AdminContentPage.jsx';
import GuestAccountPage from '../pages/booking/GuestAccountPage.jsx';

function GuestLoginRoute() {
  const [searchParams] = useSearchParams();

  if (searchParams.get('mode') === 'admin') {
    const legacyParams = new URLSearchParams(searchParams);
    legacyParams.delete('mode');
    const query = legacyParams.toString();
    return (
      <Navigate
        to={`${ROUTES.ADMIN_LOGIN}${query ? `?${query}` : ''}`}
        replace
      />
    );
  }

  return <LoginPage />;
}

const ROUTE_TITLES = [
  [ROUTES.HOME, 'Hotel Elara | Salt Lake City, Kolkata'],
  [ROUTES.ROOMS, 'Rooms & Suites | Hotel Elara'],
  [ROUTES.FACILITIES, 'Facilities & Experiences | Hotel Elara'],
  [ROUTES.DINING, 'Veranda Dining | Hotel Elara'],
  [ROUTES.ABOUT, 'About Team 04 | Hotel Elara'],
  [ROUTES.CONTACT, 'Concierge & Contact | Hotel Elara'],
  [ROUTES.LOGIN, 'Guest Sign In | Hotel Elara'],
  [ROUTES.ADMIN_LOGIN, 'Admin Sign In | Hotel Elara'],
  [ROUTES.REGISTER, 'Create Account | Hotel Elara'],
  [ROUTES.FORGOT_PASSWORD, 'Reset Password | Hotel Elara'],
  [ROUTES.GUEST_ACCOUNT, 'Guest Account | Hotel Elara'],
  [ROUTES.ADMIN_DASHBOARD, 'Admin Overview | Hotel Elara'],
  [ROUTES.ADMIN_ROOMS, 'Admin Rooms & Suites | Hotel Elara'],
  [ROUTES.ADMIN_PAYMENTS, 'Admin Test Payments | Hotel Elara'],
  [ROUTES.ADMIN_BOOKINGS, 'Admin Bookings | Hotel Elara'],
  [ROUTES.ADMIN_AVAILABILITY, 'Admin Availability | Hotel Elara'],
  [ROUTES.ADMIN_REPORTS, 'Admin Reports | Hotel Elara'],
  [ROUTES.ADMIN_GUESTS, 'Admin Guests | Hotel Elara'],
  [ROUTES.ADMIN_AUDIT_LOGS, 'Admin Audit Logs | Hotel Elara'],
  [ROUTES.ADMIN_OPERATIONS, 'Admin Operations | Hotel Elara'],
];

function RouteAnnouncer() {
  const { pathname } = useLocation();
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    const exact = ROUTE_TITLES.find(([route]) => route === pathname);
    let title = exact?.[1];
    if (!title) {
      if (pathname.startsWith('/rooms/')) title = 'Suite Details | Hotel Elara';
      else if (pathname.startsWith('/admin/bookings/')) title = 'Booking Detail | Hotel Elara';
      else if (pathname.startsWith('/admin/guests/')) title = 'Guest Detail | Hotel Elara';
      else title = 'Hotel Elara';
    }
    document.title = title;
    setAnnouncement(`Navigated to ${title.replace(' | Hotel Elara', '')}`);
  }, [pathname]);

  return (
    <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {announcement}
    </p>
  );
}

/**
 * Public pages and authenticated guest/admin application routes.
 */
export function AppRouter() {
  return (
    <>
      <RouteAnnouncer />
      <Routes>
      {import.meta.env.DEV ? (
        <Route path={ROUTES.TEST_OTP} element={<TestOtpPage />} />
      ) : (
        <Route element={<ProtectedRoute admin />}>
          <Route path={ROUTES.TEST_OTP} element={<TestOtpPage />} />
        </Route>
      )}
      {import.meta.env.DEV ? (
        <Route path={ROUTES.TEST_EMAIL_OTP} element={<TestEmailOtpPage />} />
      ) : (
        <Route element={<ProtectedRoute admin />}>
          <Route path={ROUTES.TEST_EMAIL_OTP} element={<TestEmailOtpPage />} />
        </Route>
      )}

      {/* Public Hotel Website */}
      <Route element={<PublicLayout />}>
        <Route path={ROUTES.HOME} element={<HomePage />} />
        <Route path={ROUTES.ROOMS} element={<RoomsPage />} />
        <Route path={ROUTES.ROOM_DETAILS} element={<RoomDetailsPage />} />
        <Route path={ROUTES.FACILITIES} element={<FacilitiesPage />} />
        <Route path={ROUTES.DINING} element={<DiningPage />} />
        <Route path={ROUTES.ABOUT} element={<AboutPage />} />
        <Route path={ROUTES.CONTACT} element={<ContactPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Authentication */}
      <Route element={<AuthLayout />}>
        <Route path={ROUTES.LOGIN} element={<GuestLoginRoute />} />
        <Route path={ROUTES.ADMIN_LOGIN} element={<LoginPage adminMode />} />
        <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
        <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<GuestLayout />}>
          <Route path={ROUTES.GUEST_ACCOUNT} element={<GuestAccountPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute admin />}>
        <Route element={<AdminLayout />}>
          <Route path={ROUTES.ADMIN_DASHBOARD} element={<AdminDashboardPage />} />
          <Route path={ROUTES.ADMIN_ROOMS} element={<AdminRoomsPage />} />
          <Route path={ROUTES.ADMIN_PAYMENTS} element={<AdminTestPaymentsPage />} />
          <Route path={ROUTES.ADMIN_BOOKINGS} element={<AdminBookingsPage />} />
          <Route path={ROUTES.ADMIN_BOOKING_DETAIL} element={<AdminBookingDetailPage />} />
          <Route path={ROUTES.ADMIN_AVAILABILITY} element={<AdminAvailabilityPage />} />
          <Route path={ROUTES.ADMIN_REPORTS} element={<AdminReportsPage />} />
          <Route path={ROUTES.ADMIN_GUESTS} element={<AdminGuestsPage />} />
          <Route path={ROUTES.ADMIN_GUEST_DETAIL} element={<AdminGuestDetailPage />} />
          <Route path={ROUTES.ADMIN_AUDIT_LOGS} element={<AdminAuditLogsPage />} />
          <Route path={ROUTES.ADMIN_OPERATIONS} element={<AdminOperationsPage />} />
          <Route path={ROUTES.ADMIN_CONTENT} element={<AdminContentPage section="facilities" />} />
          <Route path={ROUTES.ADMIN_CONTENT_FACILITIES} element={<AdminContentPage section="facilities" />} />
          <Route path={ROUTES.ADMIN_CONTENT_DINING} element={<AdminContentPage section="dining" />} />
          <Route path={ROUTES.ADMIN_CONTENT_GALLERY} element={<AdminContentPage section="gallery" />} />
          <Route path={ROUTES.ADMIN_CONTENT_TESTIMONIALS} element={<AdminContentPage section="testimonials" />} />
          <Route path={ROUTES.ADMIN_CONTENT_SETTINGS} element={<AdminContentPage section="settings" />} />
        </Route>
      </Route>

      {/* Legacy redirect fallback */}
      <Route path="/home" element={<Navigate to={ROUTES.HOME} replace />} />
    </Routes>
    </>
  );
}

export default AppRouter;

