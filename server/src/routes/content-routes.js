import { Router } from 'express';
import { asyncHandler } from '../utils/async-handler.js';
import { createRateLimiter } from '../utils/rate-limit.js';
import {
  getPublicDining,
  getPublicFacilities,
  getPublicFacilityBySlug,
  getPublicGallery,
  getPublicSettings,
  getPublicTestimonials,
} from '../services/content-service.js';

const router = Router();

const publicContentLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 240,
});

router.use(publicContentLimiter);

function sendCachedPublicResponse(request, response, cacheEntry) {
  response.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  response.setHeader('ETag', cacheEntry.etag);
  response.setHeader('Last-Modified', cacheEntry.lastModified);

  const ifNoneMatch = request.headers['if-none-match'];
  if (ifNoneMatch && ifNoneMatch.split(',').map((s) => s.trim()).includes(cacheEntry.etag)) {
    response.status(304).end();
    return;
  }
  response.json(cacheEntry.payload);
}

router.get(
  '/facilities',
  asyncHandler(async (request, response) => {
    const entry = await getPublicFacilities(request.app.locals.repository);
    sendCachedPublicResponse(request, response, entry);
  })
);

router.get(
  '/facilities/:slug',
  asyncHandler(async (request, response) => {
    const entry = await getPublicFacilityBySlug(request.app.locals.repository, request.params.slug);
    sendCachedPublicResponse(request, response, entry);
  })
);

router.get(
  '/dining',
  asyncHandler(async (request, response) => {
    const entry = await getPublicDining(request.app.locals.repository);
    sendCachedPublicResponse(request, response, entry);
  })
);

router.get(
  '/dining/:slug',
  asyncHandler(async (request, response) => {
    const entry = await getPublicDining(request.app.locals.repository, request.params.slug);
    sendCachedPublicResponse(request, response, entry);
  })
);

router.get(
  '/gallery',
  asyncHandler(async (request, response) => {
    const entry = await getPublicGallery(request.app.locals.repository);
    sendCachedPublicResponse(request, response, entry);
  })
);

router.get(
  '/testimonials',
  asyncHandler(async (request, response) => {
    const entry = await getPublicTestimonials(request.app.locals.repository);
    sendCachedPublicResponse(request, response, entry);
  })
);

router.get(
  '/settings/public',
  asyncHandler(async (request, response) => {
    const entry = await getPublicSettings(request.app.locals.repository);
    sendCachedPublicResponse(request, response, entry);
  })
);

export default router;
