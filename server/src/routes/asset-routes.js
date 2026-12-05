import { Router } from 'express';
import { getPublicAssetUrl } from '../services/s3-service.js';
import { asyncHandler } from '../utils/async-handler.js';

const router = Router();

router.get(
  '/public/:category/:version/:filename',
  asyncHandler(async (request, response) => {
    const url = await getPublicAssetUrl(request.params);
    response
      .set('Cache-Control', 'no-store')
      .set('Referrer-Policy', 'no-referrer')
      .redirect(302, url);
  })
);

export default router;
