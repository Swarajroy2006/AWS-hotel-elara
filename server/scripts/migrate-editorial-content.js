import { ALL_DEVELOPMENT_CONTENT } from '../src/data/development-content.js';
import { createRepository } from '../src/repositories/index.js';
import { assertPublishable } from '../src/services/content-service.js';

export function parseMigrationArgs(argv = process.argv.slice(2)) {
  const flags = new Set(argv);
  return {
    dryRun: flags.has('--dry-run'),
    publish: flags.has('--publish'),
    overwrite: flags.has('--overwrite'),
  };
}

function collectAssets(item) {
  const assets = [];
  if (item.imageAsset?.assetId) assets.push(item.imageAsset);
  if (item.heroImageAsset?.assetId) assets.push(item.heroImageAsset);
  if (item.aboutImageAsset?.assetId) assets.push(item.aboutImageAsset);
  for (const sec of item.secondaryImageAssets || []) {
    if (sec?.assetId) assets.push(sec);
  }
  return assets;
}

export async function migrateEditorialContent({
  repository,
  items = ALL_DEVELOPMENT_CONTENT,
  dryRun = false,
  publish = false,
  overwrite = false,
} = {}) {
  const report = {
    dryRun,
    publish,
    overwrite,
    created: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
    details: [],
  };

  for (const seed of items) {
    const now = new Date().toISOString();
    const targetStatus = publish ? 'PUBLISHED' : 'DRAFT';
    const candidate = {
      ...structuredClone(seed),
      status: targetStatus,
      createdAt: now,
      updatedAt: now,
      publishedAt: publish ? now : null,
      createdBy: 'migration-script',
      updatedBy: 'migration-script',
      version: 1,
    };

    try {
      if (publish) {
        await assertPublishable(candidate.contentType, candidate);
      }

      const existing = await repository.getContent(candidate.contentType, candidate.contentId);
      if (existing) {
        if (!overwrite) {
          report.skipped += 1;
          report.details.push({
            action: 'skipped',
            contentType: candidate.contentType,
            contentId: candidate.contentId,
            reason: 'already_exists',
          });
          continue;
        }

        if (!dryRun) {
          for (const asset of collectAssets(candidate)) {
            const existingAsset = await repository.getContentAsset(asset.assetId);
            if (!existingAsset) {
              await repository.saveContentAsset(asset);
            }
          }
          await repository.updateContent(
            {
              ...candidate,
              createdAt: existing.createdAt || now,
              createdBy: existing.createdBy || 'migration-script',
              version: (existing.version ?? 1) + 1,
            },
            {
              previousSlug: existing.slug,
              expectedVersion: existing.version,
            }
          );
        }
        report.updated += 1;
        report.details.push({
          action: dryRun ? 'would_update' : 'updated',
          contentType: candidate.contentType,
          contentId: candidate.contentId,
          status: targetStatus,
        });
        continue;
      }

      if (!dryRun) {
        for (const asset of collectAssets(candidate)) {
          const existingAsset = await repository.getContentAsset(asset.assetId);
          if (!existingAsset) {
            await repository.saveContentAsset(asset);
          }
        }
        await repository.createContent(candidate);
      }
      report.created += 1;
      report.details.push({
        action: dryRun ? 'would_create' : 'created',
        contentType: candidate.contentType,
        contentId: candidate.contentId,
        status: targetStatus,
      });
    } catch (error) {
      report.failed += 1;
      report.details.push({
        action: 'failed',
        contentType: candidate.contentType,
        contentId: candidate.contentId,
        error: error.message,
      });
    }
  }

  return report;
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('migrate-editorial-content.js')) {
  const options = parseMigrationArgs();
  const repository = createRepository({ seedContent: false });
  const report = await migrateEditorialContent({ repository, ...options });
  console.log(JSON.stringify(report, null, 2));
  if (report.failed > 0) {
    process.exitCode = 1;
  }
}
