import {
  DINING_FIXTURE,
  FACILITIES_FIXTURE,
  GALLERY_FIXTURE,
  TESTIMONIALS_FIXTURE,
} from '../../constants/temporaryFixtures.js';

export async function getFacilities() {
  return { facilities: FACILITIES_FIXTURE, source: 'hotel-content' };
}

export async function getDiningOverview() {
  return { dining: DINING_FIXTURE, source: 'hotel-content' };
}

export async function getGalleryImages() {
  return { images: GALLERY_FIXTURE, source: 'hotel-content' };
}

export async function getTestimonials() {
  return { testimonials: TESTIMONIALS_FIXTURE, source: 'hotel-content' };
}

export async function submitContactInquiry(_payload) {
  return {
    delivered: false,
    message: 'Your details are valid, but this form is not connected to a message service yet. Please call or email the concierge.',
  };
}

