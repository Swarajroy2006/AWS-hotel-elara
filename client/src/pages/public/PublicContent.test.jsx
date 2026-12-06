import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../test/test-utils.jsx';
import FacilitiesPage from './FacilitiesPage.jsx';
import DiningPage from './DiningPage.jsx';
import * as hotelService from '../../services/api/hotelService.js';

vi.mock('../../services/api/hotelService.js', () => ({
  getFacilities: vi.fn(),
  getFacilityBySlug: vi.fn(),
  getDiningOverview: vi.fn(),
  getGalleryImages: vi.fn(),
  getTestimonials: vi.fn(),
  getPublicSettings: vi.fn(),
  submitContactInquiry: vi.fn(),
}));

describe('Public editorial pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders API-returned facilities and does not fall back to fixtures on API error', async () => {
    hotelService.getFacilities.mockResolvedValueOnce({
      facilities: [
        {
          id: 'cms-thermal-bath',
          name: 'CMS Thermal Bath',
          category: 'Wellness',
          hours: '8:00 AM – 8:00 PM',
          summary: 'API-persisted thermal bath description.',
          highlights: ['Mineral water'],
          iconKey: 'Sparkles',
          image: '/images/facility-spa.jpg',
        },
      ],
    });

    renderWithProviders(<FacilitiesPage />);
    await waitFor(() => {
      expect(screen.getByText('CMS Thermal Bath')).toBeInTheDocument();
    });
    expect(screen.queryByText('Heated Limestone Pool')).not.toBeInTheDocument();

    // Error state instead of silent fixture fallback
    hotelService.getFacilities.mockRejectedValueOnce(new Error('Network error'));
    renderWithProviders(<FacilitiesPage />);
    await waitFor(() => {
      expect(
        screen.getByText('Facilities could not be loaded. Please try again.')
      ).toBeInTheDocument();
    });
    expect(screen.queryByText('Heated Limestone Pool')).not.toBeInTheDocument();
  });

  it('renders API-returned dining overview and menu items, and shows error on failure', async () => {
    hotelService.getDiningOverview.mockResolvedValueOnce({
      dining: {
        restaurantName: 'CMS Veranda Table',
        cuisine: 'Coastal Hearth',
        chefNote: 'Fresh seasonal harvest from local farms.',
        heroImage: '/images/dining-interior.jpg',
        secondaryImages: ['/images/dining-dish-1.jpg', '/images/dining-cocktail.jpg'],
        openingHours: [{ service: 'Dinner', hours: '6:00 PM – 10:00 PM' }],
        categories: ['All', 'Evening Hearth'],
        menuItems: [
          {
            id: 'cms-sea-bass',
            category: 'Evening Hearth',
            name: 'CMS Roasted Sea Bass',
            description: 'Saffron fennel broth.',
            price: 3200,
            dietary: 'Gluten-Free',
            image: '/images/dining-dish-1.jpg',
          },
        ],
      },
    });

    renderWithProviders(<DiningPage />);
    await waitFor(() => {
      expect(screen.getByText('CMS Veranda Table')).toBeInTheDocument();
      expect(screen.getByText('CMS Roasted Sea Bass')).toBeInTheDocument();
    });

    hotelService.getDiningOverview.mockRejectedValueOnce(new Error('Server down'));
    renderWithProviders(<DiningPage />);
    await waitFor(() => {
      expect(
        screen.getByText('Dining information could not be loaded. Please try again.')
      ).toBeInTheDocument();
    });
  });
});
