import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import RoomCard from './RoomCard.jsx';

describe('RoomCard', () => {
  it('does not replace a missing room photo with the generic hotel image', () => {
    render(
      <MemoryRouter>
        <RoomCard
          room={{
            roomId: 'room-without-photo',
            name: 'Room Without Photo',
            category: 'Deluxe',
            mainImage: 'https://example.invalid/missing-room.jpg',
            pricePerNight: 12000,
            description: 'A comfortable room.',
            maxOccupancy: 2,
            bedType: 'King Bed',
            roomSizeSqFt: 500,
            amenities: [],
          }}
        />
      </MemoryRouter>
    );

    const imageLink = screen.getByRole('link', { name: 'View Room Without Photo details' });
    fireEvent.error(within(imageLink).getByRole('img'));

    expect(within(imageLink).queryByRole('img')).not.toBeInTheDocument();
  });
});
