export const DATA_SOURCES = Object.freeze({
  API: 'api',
  FIXTURES: 'fixtures',
});

export function configuredDataSource(environmentKey, fallback = DATA_SOURCES.API) {
  return import.meta.env[environmentKey] === DATA_SOURCES.FIXTURES
    ? DATA_SOURCES.FIXTURES
    : fallback;
}
