import fullLogo from '../assets/images/logo/full.png';
import textLogo from '../assets/images/logo/text.png';

/**
 * Brand identity and property details for Hotel Elara.
 */
export const HOTEL_INFO = {
  name: 'Hotel Elara',
  logo: {
    wordmark: textLogo,
    scenic: fullLogo,
  },
  tagline: 'Stay Beyond Expectations.',
  heroSubcopy:
    'Discover exceptional comfort, thoughtful hospitality and unforgettable moments.',
  address: {
    street: 'EM-4/1, Sector-V',
    city: 'Salt Lake, Kolkata',
    postalCode: '700091',
    region: 'West Bengal, India',
    full: 'EM-4/1, Sector-V, Salt Lake, Kolkata-700091, West Bengal, India',
  },
  contact: {
    phone: '+91 8697459659',
    conciergeEmail: 'info@hotelelara.xyz',
    reservationsEmail: 'info@hotelelara.xyz',
    eventsEmail: 'info@hotelelara.xyz',
  },
  hours: {
    checkIn: '3:00 PM',
    checkOut: '12:00 PM',
    frontDesk: '24 Hours Daily',
  },
  socials: [
    { label: 'Instagram', handle: '@hotelelara', href: 'https://instagram.com' },
    { label: 'Pinterest', handle: 'Hotel Elara', href: 'https://pinterest.com' },
    { label: 'Journal', handle: 'Elara Notes', href: '/about' },
  ],
};

