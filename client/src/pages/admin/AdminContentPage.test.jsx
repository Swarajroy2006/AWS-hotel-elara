import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/test-utils.jsx';
import AppRouter from '../../routes/AppRouter.jsx';
import AdminContentPage from './AdminContentPage.jsx';
import ContentForm from '../../components/admin/content/ContentForm.jsx';
import ContentImageUploader from '../../components/admin/content/ContentImageUploader.jsx';
import * as adminService from '../../services/api/adminService.js';

vi.mock('../../services/api/adminService.js', () => ({
  getAdminDashboard: vi.fn(),
  getAdminRooms: vi.fn(),
  saveAdminRoom: vi.fn(),
  archiveAdminRoom: vi.fn(),
  setAdminRoomStatus: vi.fn(),
  uploadAdminRoomImage: vi.fn(),
  deleteAdminRoomImage: vi.fn(),
  getAdminBookings: vi.fn(),
  getAdminBookingsPage: vi.fn(),
  getAdminBookingDetail: vi.fn(),
  checkInAdminBooking: vi.fn(),
  checkOutAdminBooking: vi.fn(),
  cancelAdminBooking: vi.fn(),
  refundAdminBooking: vi.fn(),
  updateAdminBookingStatus: vi.fn(),
  getAdminAvailability: vi.fn(),
  getAdminRevenueReport: vi.fn(),
  getAdminGuests: vi.fn(),
  getAdminGuestDetail: vi.fn(),
  updateAdminGuestStatus: vi.fn(),
  updateAdminUserRole: vi.fn(),
  getAdminAuditLogs: vi.fn(),
  getAdminOperationsHealth: vi.fn(),
  getAdminOperationsErrors: vi.fn(),
  getAdminFailedPayments: vi.fn(),
  getAdminContent: vi.fn(),
  getAdminContentItem: vi.fn(),
  createAdminContentItem: vi.fn(),
  updateAdminContentItem: vi.fn(),
  publishAdminContentItem: vi.fn(),
  unpublishAdminContentItem: vi.fn(),
  archiveAdminContentItem: vi.fn(),
  restoreAdminContentItem: vi.fn(),
  reorderAdminContentItems: vi.fn(),
  uploadAdminContentAsset: vi.fn(),
  deleteAdminContentAsset: vi.fn(),
}));

const adminAuth = {
  user: { userId: 'admin-1', email: 'admin@elara.test', role: 'ADMIN' },
  loading: false,
  isAdmin: true,
  signOut: vi.fn(),
};

const sampleDining = [
  {
    id: 'swimming-pool',
    slug: 'swimming-pool',
    contentType: 'DINING_OVERVIEW',
    restaurantName: 'Heated Limestone Pool',
    cuisine: 'Coastal',
    chefNote: 'Seasonal coastal dining.',
    sortOrder: 10,
    status: 'PUBLISHED',
    version: 2,
    updatedAt: '2026-12-01T10:00:00.000Z',
    updatedBy: 'admin-1',
  },
  {
    id: 'cedar-sauna',
    slug: 'cedar-sauna',
    contentType: 'DINING_OVERVIEW',
    restaurantName: 'Cedar Table',
    cuisine: 'Hearth',
    chefNote: 'Quiet garden dining.',
    sortOrder: 20,
    status: 'DRAFT',
    version: 1,
    updatedAt: '2026-12-02T10:00:00.000Z',
    updatedBy: 'admin-1',
  },
];

describe('AdminContentPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminService.getAdminContent.mockResolvedValue({
      items: sampleDining,
      page: { limit: 100, hasNextPage: false, nextCursor: null },
    });
  });

  it('redirects non-admin users away from /admin/content', async () => {
    renderWithProviders(<AppRouter />, {
      route: '/admin/content',
      auth: { user: { userId: 'g-1', role: 'GUEST' }, loading: false, isAdmin: false },
    });

    await waitFor(() => {
      expect(screen.queryByText('Hotel Content & Publishing')).not.toBeInTheDocument();
    });
  });

  it('supports image upload preview and removal in ContentImageUploader', async () => {
    const user = userEvent.setup();
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:preview-url');
    URL.revokeObjectURL = vi.fn();

    const onUpload = vi.fn();
    renderWithProviders(<ContentImageUploader onUpload={onUpload} />);

    const fileInput = document.querySelector('input[type="file"]');
    const validFile = new File(['pngbytes'], 'pool.png', { type: 'image/png' });
    await user.upload(fileInput, validFile);

    expect(screen.getByAltText('Pending upload preview')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove pending upload' }));
    expect(screen.queryByAltText('Pending upload preview')).not.toBeInTheDocument();

    URL.createObjectURL = origCreateObjectUrl;
    URL.revokeObjectURL = origRevokeObjectUrl;
  });

  it('routes venue hero and gallery uploads to their separate image fields', async () => {
    const user = userEvent.setup();
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:preview-url');
    URL.revokeObjectURL = vi.fn();
    const item = {
      id: 'veranda',
      slug: 'veranda',
      restaurantName: 'Veranda at Hotel Elara',
      cuisine: 'Coastal Hearth',
      chefNote: 'Fresh seasonal harvest from local farms.',
      openingHours: [{ service: 'Dinner', hours: '6:00 PM – 10:00 PM' }],
      categories: ['All', 'Dinner'],
      status: 'DRAFT',
      version: 1,
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const onUploadAsset = vi.fn().mockResolvedValue({});
    renderWithProviders(
      <ContentForm
        contentType="DINING_OVERVIEW"
        item={item}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onUploadAsset={onUploadAsset}
        onDeleteAsset={vi.fn()}
      />
    );

    const heroInput = screen.getByLabelText('Upload restaurant hero photo');
    const galleryInput = screen.getByLabelText('Add restaurant gallery photo');
    const file = new File(['pngbytes'], 'dining.png', { type: 'image/png' });
    await user.upload(heroInput, file);
    await user.click(within(heroInput.closest('.space-y-3')).getByRole('button', { name: 'Upload' }));

    await user.upload(galleryInput, file);
    await user.click(within(galleryInput.closest('.space-y-3')).getByRole('button', { name: 'Upload' }));

    await waitFor(() => {
      expect(onUploadAsset).toHaveBeenNthCalledWith(1, item, file, {
        altText: '',
        field: 'heroImage',
      });
      expect(onUploadAsset).toHaveBeenNthCalledWith(2, item, file, {
        altText: '',
        field: 'secondaryImage',
      });
    });

    URL.createObjectURL = origCreateObjectUrl;
    URL.revokeObjectURL = origRevokeObjectUrl;
  });

  it('labels menu-item uploads as menu photos and stores them in the image field', async () => {
    const user = userEvent.setup();
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:preview-url');
    URL.revokeObjectURL = vi.fn();
    const item = {
      id: 'sea-bass',
      slug: 'sea-bass',
      diningId: 'veranda',
      category: 'Dinner',
      name: 'Roasted Sea Bass',
      description: 'Saffron fennel broth.',
      price: 3200,
      currency: 'INR',
      status: 'DRAFT',
      version: 1,
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const onUploadAsset = vi.fn().mockResolvedValue({});
    renderWithProviders(
      <ContentForm
        contentType="DINING_ITEM"
        item={item}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onUploadAsset={onUploadAsset}
        onDeleteAsset={vi.fn()}
      />
    );

    const file = new File(['pngbytes'], 'sea-bass.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Upload menu photo'), file);
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    await waitFor(() => {
      expect(onUploadAsset).toHaveBeenCalledWith(item, file, {
        altText: '',
        field: 'image',
      });
    });

    URL.createObjectURL = origCreateObjectUrl;
    URL.revokeObjectURL = origRevokeObjectUrl;
  });
});
