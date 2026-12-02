import { createContext, useContext, useMemo, useState } from 'react';
import { getDefaultStayDates } from '../utils/formatters.js';

const BookingSearchContext = createContext(null);

/**
 * Shared stay search state (check-in, check-out, guest count, room preference).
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
  });

  const updateSearchCriteria = (updates) => {
    setSearchCriteria((prev) => ({ ...prev, ...updates }));
  };

  const totalGuests = Number(searchCriteria.adults || 1) + Number(searchCriteria.children || 0);

  const value = useMemo(
    () => ({
      searchCriteria,
      totalGuests,
      updateSearchCriteria,
    }),
    [searchCriteria, totalGuests]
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

