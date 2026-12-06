import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { getDefaultStayDates } from '../utils/formatters.js';

const BookingSearchContext = createContext(null);

/**
 * Shared stay search state (check-in, check-out, guest count, room preference, multi-room tray).
 * Preserves selected stay details from the public search through room booking.
 */
export function BookingSearchProvider({ children }) {
  const defaults = useMemo(() => getDefaultStayDates(), []);
  const [searchCriteria, setSearchCriteria] = useState({
    checkIn: defaults.checkIn,
    checkOut: defaults.checkOut,
    adults: 2,
    children: 0,
    preferredCategory: 'All Suites & Rooms',
    promoCode: '',
  });
  const [selectedRooms, setSelectedRooms] = useState([]);

  const updateSearchCriteria = useCallback((updates) => {
    setSearchCriteria((prev) => ({ ...prev, ...updates }));
  }, []);

  const addRoomToStay = useCallback((room) => {
    if (!room?.roomId) return;
    setSelectedRooms((prev) => {
      if (prev.some((item) => item.roomId === room.roomId)) return prev;
      return [
        ...prev,
        {
          roomId: room.roomId,
          name: room.name,
          category: room.category,
          pricePerNight: room.pricePerNight,
          maxOccupancy: room.maxOccupancy,
          currency: room.currency || 'INR',
        },
      ];
    });
  }, []);

  const removeRoomFromStay = useCallback((roomId) => {
    setSelectedRooms((prev) => prev.filter((item) => item.roomId !== roomId));
  }, []);

  const clearSelectedRooms = useCallback(() => {
    setSelectedRooms([]);
  }, []);

  const totalGuests = Number(searchCriteria.adults || 1) + Number(searchCriteria.children || 0);

  const value = useMemo(
    () => ({
      searchCriteria,
      totalGuests,
      selectedRooms,
      updateSearchCriteria,
      addRoomToStay,
      removeRoomFromStay,
      clearSelectedRooms,
    }),
    [
      searchCriteria,
      totalGuests,
      selectedRooms,
      updateSearchCriteria,
      addRoomToStay,
      removeRoomFromStay,
      clearSelectedRooms,
    ]
  );

  return (
    <BookingSearchContext.Provider value={value}>{children}</BookingSearchContext.Provider>
  );
}

export function useBookingSearch() {
  const context = useContext(BookingSearchContext);
  if (!context) {
    throw new Error('useBookingSearch must be used within a BookingSearchProvider');
  }
  return context;
}
