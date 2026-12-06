import { Router } from 'express';
import multer from 'multer';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import { asyncHandler } from '../utils/async-handler.js';
import { createRateLimiter } from '../utils/rate-limit.js';
import { auditContextFromRequest, recordAuditEvent } from '../services/audit-service.js';
import {
  archiveAdminContentItem,
  createAdminContentItem,
  getAdminContentItem,
  listAdminContent,
  normalizeContentType,
  publishAdminContentItem,
  removeContentAsset,
  reorderAdminContentItems,
  restoreAdminContentItem,
  unpublishAdminContentItem,
  updateAdminContentItem,
  uploadAndAttachContentAsset,
} from '../services/content-service.js';
import { ALLOWED_CONTENT_IMAGE_MIME_TYPES, contentAssetUploadBodySchema } from '../validators/content-schemas.js';

const router = Router();

const editorialUploadLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: environment.s3.uploadMaxBytes,
    files: 1,
    fields: 4,
    parts: 5,
    fieldNameSize: 100,
    headerPairs: 100,
  },
  fileFilter(_request, file, callback) {
    if (!ALLOWED_CONTENT_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      callback(
        new AppError(
          400,
          'Upload a JPEG, PNG, WebP, or AVIF image.',
          'INVALID_IMAGE_TYPE'
        )
      );
      return;
    }
    callback(null, true);
  },
});

router.use((_request, response, next) => {
  response.setHeader('Cache-Control', 'no-store');
  next();
});

router.get(
  '/',
  asyncHandler(async (request, response) => {
    const rawQuery = { ...request.query };
    if (rawQuery.type) {
      rawQuery.type = normalizeContentType(rawQuery.type);
    }
    const result = await listAdminContent(request.app.locals.repository, rawQuery);
    response.json({ success: true, ...result });
  })
);

router.post(
  '/:type',
  asyncHandler(async (request, response) => {
    const item = await createAdminContentItem(
      request.app.locals.repository,
      request.params.type,
      request.body,
      request.user.userId
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_CREATE',
      entityType: item.contentType,
      entityId: item.id,
      afterSummary: { slug: item.slug, status: item.status, version: item.version },
    });
    response.status(201).json({ success: true, item });
  })
);

router.patch(
  '/:type/reorder',
  asyncHandler(async (request, response) => {
    const contentType = normalizeContentType(request.params.type);
    const items = await reorderAdminContentItems(
      request.app.locals.repository,
      contentType,
      request.body,
      request.user.userId
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_REORDER',
      entityType: contentType,
      entityId: 'bulk',
      afterSummary: { count: items.length },
    });
    response.json({ success: true, items });
  })
);

router.get(
  '/:type/:id',
  asyncHandler(async (request, response) => {
    const item = await getAdminContentItem(
      request.app.locals.repository,
      request.params.type,
      request.params.id
    );
    response.json({ success: true, item });
  })
);

router.put(
  '/:type/:id',
  asyncHandler(async (request, response) => {
    const item = await updateAdminContentItem(
      request.app.locals.repository,
      request.params.type,
      request.params.id,
      request.body,
      request.user.userId
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_UPDATE',
      entityType: item.contentType,
      entityId: item.id,
      afterSummary: { slug: item.slug, status: item.status, version: item.version },
    });
    response.json({ success: true, item });
  })
);

router.patch(
  '/:type/:id/publish',
  asyncHandler(async (request, response) => {
    const item = await publishAdminContentItem(
      request.app.locals.repository,
      request.params.type,
      request.params.id,
      request.body,
      request.user.userId
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_PUBLISH',
      entityType: item.contentType,
      entityId: item.id,
      afterSummary: { status: item.status, publishedAt: item.publishedAt, version: item.version },
    });
    response.json({ success: true, item });
  })
);

router.patch(
  '/:type/:id/unpublish',
  asyncHandler(async (request, response) => {
    const item = await unpublishAdminContentItem(
      request.app.locals.repository,
      request.params.type,
      request.params.id,
      request.body,
      request.user.userId
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_UNPUBLISH',
      entityType: item.contentType,
      entityId: item.id,
      afterSummary: { status: item.status, version: item.version },
    });
    response.json({ success: true, item });
  })
);

router.patch(
  '/:type/:id/archive',
  asyncHandler(async (request, response) => {
    const item = await archiveAdminContentItem(
      request.app.locals.repository,
      request.params.type,
      request.params.id,
      request.body,
      request.user.userId
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_ARCHIVE',
      entityType: item.contentType,
      entityId: item.id,
      afterSummary: { status: item.status, version: item.version },
    });
    response.json({ success: true, item });
  })
);

router.patch(
  '/:type/:id/restore',
  asyncHandler(async (request, response) => {
    const item = await restoreAdminContentItem(
      request.app.locals.repository,
      request.params.type,
      request.params.id,
      request.body,
      request.user.userId
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_RESTORE',
      entityType: item.contentType,
      entityId: item.id,
      afterSummary: { status: item.status, version: item.version },
    });
    response.json({ success: true, item });
  })
);

router.delete(
  '/:type/:id',
  asyncHandler(async (request, response) => {
    const item = await archiveAdminContentItem(
      request.app.locals.repository,
      request.params.type,
      request.params.id,
      request.body || {},
      request.user.userId
    );
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_ARCHIVE',
      entityType: item.contentType,
      entityId: item.id,
      afterSummary: { status: item.status, version: item.version },
    });
    response.json({ success: true, item });
  })
);

router.post(
  '/:type/:id/assets',
  editorialUploadLimiter,
  upload.single('image'),
  asyncHandler(async (request, response) => {
    const { altText, field } = contentAssetUploadBodySchema.parse(request.body || {});
    const result = await uploadAndAttachContentAsset(request.app.locals.repository, {
      rawType: request.params.type,
      contentId: request.params.id,
      file: request.file,
      altText,
      field,
      actorUserId: request.user.userId,
    });
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_ASSET_UPLOAD',
      entityType: result.item.contentType,
      entityId: result.item.id,
      afterSummary: { assetId: result.asset.assetId, field },
    });
    response.status(201).json({ success: true, ...result });
  })
);

router.delete(
  '/:type/:id/assets/:assetId',
  asyncHandler(async (request, response) => {
    const result = await removeContentAsset(request.app.locals.repository, {
      rawType: request.params.type,
      contentId: request.params.id,
      assetId: request.params.assetId,
      actorUserId: request.user.userId,
    });
    await recordAuditEvent(request.app.locals.repository, {
      ...auditContextFromRequest(request),
      action: 'CONTENT_ASSET_DELETE',
      entityType: result.item.contentType,
      entityId: result.item.id,
      afterSummary: { deletedAssetId: result.deletedAssetId },
    });
    response.json({ success: true, ...result });
  })
);

export default router;
