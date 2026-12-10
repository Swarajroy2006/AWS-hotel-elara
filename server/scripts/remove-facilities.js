import { createRepository } from '../src/repositories/index.js';

export async function removeFacilities({ repository, dryRun = true } = {}) {
  const activeRepository = repository || createRepository({ seedContent: false });
  const items = activeRepository.listFacilities
    ? await activeRepository.listFacilities()
    : [];
  const ids = items.map((item) => item.contentId);

  const report = {
    dryRun,
    found: ids.length,
    deleted: 0,
    ids,
  };

  if (!dryRun) {
    report.deleted = await activeRepository.deleteFacilities();
  }

  return report;
}

const apply = process.argv.includes('--apply');
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('remove-facilities.js')) {
  const report = await removeFacilities({ dryRun: !apply });
  console.log(JSON.stringify(report, null, 2));
}
