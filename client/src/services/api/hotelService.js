import { DATA_SOURCES, configuredDataSource } from './dataSource.js';
import { mockHotelContentApi } from './mockApi.js';

// Editorial content has no server route yet. Keeping this choice explicit makes
// the eventual content API a drop-in replacement for the mock adapter.
const contentApi = configuredDataSource('VITE_HOTEL_CONTENT_SOURCE', DATA_SOURCES.FIXTURES) === DATA_SOURCES.FIXTURES
  ? mockHotelContentApi
  : null;

function getContentApi() {
  if (!contentApi) throw new Error('Hotel content API is not configured.');
  return contentApi;
}

export async function getFacilities() {
  return getContentApi().facilities();
}

export async function getDiningOverview() {
  return getContentApi().dining();
}

export async function getGalleryImages() {
  return getContentApi().gallery();
}

export async function getTestimonials() {
  return getContentApi().testimonials();
}

export async function submitContactInquiry(_payload) {
  return {
    delivered: false,
    message: 'Your details are valid, but this form is not connected to a message service yet. Please call or email the concierge.',
  };
}

