import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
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
import AdminBookingsPage from '../pages/admin/AdminBookingsPage.jsx';
import AdminBookingDetailPage from '../pages/admin/AdminBookingDetailPage.jsx';
import AdminAvailabilityPage from '../pages/admin/AdminAvailabilityPage.jsx';
import AdminReportsPage from '../pages/admin/AdminReportsPage.jsx';
import AdminGuestsPage from '../pages/admin/AdminGuestsPage.jsx';
import AdminGuestDetailPage from '../pages/admin/AdminGuestDetailPage.jsx';
import AdminAuditLogsPage from '../pages/admin/AdminAuditLogsPage.jsx';
import AdminOperationsPage from '../pages/admin/AdminOperationsPage.jsx';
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

/**
 * Public pages and authenticated guest/admin application routes.
 */
export function AppRouter() {
  return (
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
          <Route path={ROUTES.ADMIN_BOOKINGS} element={<AdminBookingsPage />} />
          <Route path={ROUTES.ADMIN_BOOKING_DETAIL} element={<AdminBookingDetailPage />} />
          <Route path={ROUTES.ADMIN_AVAILABILITY} element={<AdminAvailabilityPage />} />
          <Route path={ROUTES.ADMIN_REPORTS} element={<AdminReportsPage />} />
          <Route path={ROUTES.ADMIN_GUESTS} element={<AdminGuestsPage />} />
          <Route path={ROUTES.ADMIN_GUEST_DETAIL} element={<AdminGuestDetailPage />} />
          <Route path={ROUTES.ADMIN_AUDIT_LOGS} element={<AdminAuditLogsPage />} />
          <Route path={ROUTES.ADMIN_OPERATIONS} element={<AdminOperationsPage />} />
        </Route>
      </Route>

      {/* Legacy redirect fallback */}
      <Route path="/home" element={<Navigate to={ROUTES.HOME} replace />} />
    </Routes>
  );
}

export default AppRouter;

