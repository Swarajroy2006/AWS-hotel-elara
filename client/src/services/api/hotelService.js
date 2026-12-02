import httpClient from './httpClient.js';
import {
  DINING_FIXTURE,
  FACILITIES_FIXTURE,
  GALLERY_FIXTURE,
  TESTIMONIALS_FIXTURE,
} from '../../constants/temporaryFixtures.js';

const USE_LIVE_API = import.meta.env.VITE_ENABLE_API === 'true';

export async function getFacilities() {
  if (USE_LIVE_API) {
    const response = await httpClient.get('/facilities');
    return response.data;
  }
  return { facilities: FACILITIES_FIXTURE, source: 'temporary-fixtures' };
}

export async function getDiningOverview() {
  if (USE_LIVE_API) {
    const response = await httpClient.get('/dining');
    return response.data;
  }
  return { dining: DINING_FIXTURE, source: 'temporary-fixtures' };
}

export async function getGalleryImages() {
  return { images: GALLERY_FIXTURE, source: 'temporary-fixtures' };
}

export async function getTestimonials() {
  return { testimonials: TESTIMONIALS_FIXTURE, source: 'temporary-fixtures' };
}

/**
 * Submits a concierge/contact inquiry.
 * Phase 1: Backend API is not yet live unless VITE_ENABLE_API=true; returns
 * an explicit status indicating backend integration is scheduled for Phase 2.
 */
export async function submitContactInquiry(payload) {
  if (USE_LIVE_API) {
    const response = await httpClient.post('/contact', payload);
    return { delivered: true, data: response.data };
  }

  return {
    delivered: false,
    phaseOneMockup: true,
    message:
      'Form validation succeeded. Live message delivery will connect to the Express backend in Phase 2.',
  };
}

