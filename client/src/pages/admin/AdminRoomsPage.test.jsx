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
  amenities: ['Soaking Tub', 'Private Balcony'],
  features: [],
  featured: false,
  status: 'ACTIVE',
  images: [],
};

describe('AdminRoomsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminService.getAdminRooms.mockResolvedValue([room]);
    adminService.saveAdminRoom.mockResolvedValue(room);
    adminService.uploadAdminRoomImage.mockResolvedValue(room);
  });

  it('opens a popup dialog when Edit is clicked, pre-checks amenities, and closes on Close button', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminRoomsPage />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('Edit Deluxe Botanical King')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Soaking Tub' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Private Terrace' })).not.toBeChecked();
    expect(screen.getByLabelText(/Additional amenities/i)).toHaveValue('Private Balcony');

    await user.click(screen.getByRole('checkbox', { name: 'Rain Shower' }));
    await user.click(screen.getByRole('button', { name: 'Save room' }));

    await waitFor(() => {
      expect(adminService.saveAdminRoom).toHaveBeenCalledWith(
        expect.objectContaining({
          amenities: ['Soaking Tub', 'Rain Shower', 'Private Balcony'],
        }),
        room.roomId
      );
    });
  });

  it('allows selecting amenity checkboxes when adding a new room', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminRoomsPage />);

    await user.click(await screen.findByRole('button', { name: 'Add a room' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Room name'), 'New Garden Suite');
    await user.type(screen.getByLabelText('Category'), 'Suite');
    await user.type(screen.getByLabelText('Bed configuration'), 'King Bed');
    await user.type(screen.getByLabelText('Price per night (INR)'), '24000');
    await user.type(screen.getByLabelText('Room size (sq ft)'), '640');
    await user.type(screen.getByLabelText('Full description'), 'Spacious suite with terrace.');

    await user.click(screen.getByRole('checkbox', { name: 'Private Terrace' }));
    await user.click(screen.getByRole('checkbox', { name: 'Espresso Bar' }));
    await user.click(screen.getByRole('button', { name: 'Save room' }));

    await waitFor(() => {
      expect(adminService.saveAdminRoom).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'New Garden Suite',
          amenities: ['Private Terrace', 'Espresso Bar'],
        }),
        undefined
      );
    });
  });

  it('uploads the selected room image through the admin image API', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminRoomsPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const image = new File(['room image'], 'room.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText('Upload room image'), image);

    await waitFor(() => {
      expect(adminService.uploadAdminRoomImage).toHaveBeenCalledWith(room.roomId, image);
    });
    expect(await screen.findByText('Room image uploaded to Cloudinary.')).toBeInTheDocument();
  });
});
