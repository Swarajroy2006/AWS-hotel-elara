import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/test-utils.jsx';
import AdminRoomsPage from './AdminRoomsPage.jsx';
import * as adminService from '../../services/api/adminService.js';

vi.mock('../../services/api/adminService.js', () => ({
  getAdminRooms: vi.fn(),
  saveAdminRoom: vi.fn(),
  setAdminRoomStatus: vi.fn(),
  uploadAdminRoomImage: vi.fn(),
  deleteAdminRoomImage: vi.fn(),
}));

const room = {
  roomId: 'deluxe-botanical-king',
  name: 'Deluxe Botanical King',
  category: 'Deluxe',
  tagline: 'A garden-facing room.',
  description: 'A quiet room with garden views and a private balcony.',
  pricePerNight: 15500,
  maxOccupancy: 2,
  bedType: 'King Bed',
  numberOfBeds: 1,
  roomSizeSqFt: 575,
  roomSizeLabel: '575 sq ft',
  floor: 'Garden Wing',
  view: 'Botanical Garden',
  amenities: [],
  features: [],
  featured: false,
  status: 'ACTIVE',
  images: [],
};

describe('AdminRoomsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminService.getAdminRooms.mockResolvedValue([room]);
    adminService.uploadAdminRoomImage.mockResolvedValue(room);
  });

  it('uploads the selected room image through the admin image API', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminRoomsPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const image = new File(['room image'], 'room.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText('Upload room image'), image);

    await waitFor(() => {
      expect(adminService.uploadAdminRoomImage).toHaveBeenCalledWith(room.roomId, image);
    });
    expect(await screen.findByText('Room image uploaded to Cloudinary.')).toBeInTheDocument();
  });
});
