import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../test/test-utils.jsx';
import FacilitiesPage from './FacilitiesPage.jsx';
import DiningPage from './DiningPage.jsx';
import HomePage from './HomePage.jsx';
import ContactPage from './ContactPage.jsx';
import AboutPage from './AboutPage.jsx';
import Footer from '../../components/layout/Footer.jsx';
import * as hotelService from '../../services/api/hotelService.js';
import * as roomsService from '../../services/api/roomsService.js';

vi.mock('../../services/api/hotelService.js', () => ({
  getFacilities: vi.fn(),
  getFacilityBySlug: vi.fn(),
  getDiningOverview: vi.fn(),
  getGalleryImages: vi.fn(),
  getTestimonials: vi.fn(),
  getPublicSettings: vi.fn(),
  submitContactInquiry: vi.fn(),
}));

vi.mock('../../services/api/roomsService.js', () => ({
  getFeaturedRooms: vi.fn().mockResolvedValue({ rooms: [] }),
}));

describe('Public editorial pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('identifies the AWS internship and links the team portrait strip to team details', () => {
    renderWithProviders(<AboutPage />);

    expect(
      screen.getByText(
        'An Amazon Web Services (AWS) internship project focused on cloud computing and web application development.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Amazon Web Services logo' })).toBeInTheDocument();

    const teamPortraits = screen.getByRole('list', { name: 'Team 04 members' });
    expect(within(teamPortraits).getAllByRole('img')).toHaveLength(6);
    expect(screen.getByRole('link', { name: 'Meet the team' })).toHaveAttribute(
      'href',
      '#team-showcase'
    );
  });

  it('shows the AWS logo in the footer and links to AWS', () => {
    renderWithProviders(<Footer />);

    const awsLink = screen.getByTitle('Amazon Web Services');
    expect(awsLink).toHaveAttribute('href', 'https://aws.amazon.com/');
    expect(within(awsLink).getByRole('img', { name: 'Amazon Web Services logo' })).toBeInTheDocument();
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

    hotelService.getDiningOverview.mockRejectedValueOnce({ response: { status: 404 } });
    renderWithProviders(<DiningPage />);
    await waitFor(() => {
      expect(
        screen.getByText('Dining information is not available yet. Please try again later.')
      ).toBeInTheDocument();
    });
    expect(screen.queryByText('Veranda at Hotel Elara')).not.toBeInTheDocument();
  });

  it('renders available HomePage editorial sections when optional CMS items return 404', async () => {
    hotelService.getFacilities.mockResolvedValueOnce({
      facilities: [
        {
          id: 'courtyard-pool',
          name: 'Courtyard Pool',
          category: 'Wellness',
          hours: '7:00 AM – 9:00 PM',
          summary: 'Heated lap pool.',
          image: '/images/facility-pool.jpg',
        },
      ],
    });
    hotelService.getGalleryImages.mockResolvedValueOnce({ images: [] });
    hotelService.getDiningOverview.mockRejectedValueOnce({ response: { status: 404 } });
    hotelService.getPublicSettings.mockRejectedValueOnce({ response: { status: 404 } });
    roomsService.getFeaturedRooms.mockResolvedValueOnce({ rooms: [] });

    renderWithProviders(<HomePage />, { booking: true });

    await waitFor(() => {
      expect(screen.getByText('Courtyard Pool')).toBeInTheDocument();
    });
    expect(
      screen.queryByText('Hotel editorial content could not be loaded. Please try again.')
    ).not.toBeInTheDocument();
  });

  it('uses default property info without showing an error when public settings return 404 on ContactPage', async () => {
    hotelService.getPublicSettings.mockRejectedValueOnce({ response: { status: 404 } });

    renderWithProviders(<ContactPage />);

    await waitFor(() => {
      expect(screen.getByText('EM-4/1, Sector-V')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Instagram/i })).toBeInTheDocument();
    });
    expect(screen.getByTitle('Map showing Techno Main Salt Lake')).toHaveAttribute(
      'src',
      expect.stringContaining('Techno%20Main%20Salt%20Lake')
    );
    expect(
      screen.queryByText('Property contact details could not be loaded from the server.')
    ).not.toBeInTheDocument();
  });
});
