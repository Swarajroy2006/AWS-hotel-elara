import { DATA_SOURCES, configuredDataSource } from './dataSource.js';
import { mockHotelContentApi } from './mockApi.js';
import httpClient from './httpClient.js';

const contentDataSource = import.meta.env.DEV
  ? configuredDataSource('VITE_HOTEL_CONTENT_SOURCE', DATA_SOURCES.API)
  : DATA_SOURCES.API;

const useFixtures = contentDataSource === DATA_SOURCES.FIXTURES;

export async function getFacilities() {
  if (useFixtures) return mockHotelContentApi.facilities();
  const { data } = await httpClient.get('/content/facilities');
  return data;
}

export async function getFacilityBySlug(slug) {
  if (useFixtures) {
    const { facilities } = await mockHotelContentApi.facilities();
    return { facility: facilities.find((f) => f.id === slug || f.slug === slug) || null };
  }
  const { data } = await httpClient.get(`/content/facilities/${encodeURIComponent(slug)}`);
  return data;
}

export async function getDiningOverview() {
  if (useFixtures) return mockHotelContentApi.dining();
  const { data } = await httpClient.get('/content/dining');
  return data;
}

export async function getGalleryImages() {
  if (useFixtures) return mockHotelContentApi.gallery();
  const { data } = await httpClient.get('/content/gallery');
  return data;
}

export async function getTestimonials() {
  if (useFixtures) return mockHotelContentApi.testimonials();
  const { data } = await httpClient.get('/content/testimonials');
  return data;
}

export async function getPublicSettings() {
  if (useFixtures) {
    const { HOTEL_INFO } = await import('../../constants/hotelInfo.js');
    return { settings: HOTEL_INFO };
  }
  const { data } = await httpClient.get('/content/settings/public');
  return data;
}

export async function submitContactInquiry(payload) {
  const { data } = await httpClient.post('/contact', payload);
  return data;
}
