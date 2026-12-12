/**
 * HTTP controller boundary.
 *
 * Routes currently contain the project's HTTP translation layer. Keep this
 * module intentionally dependency-free so future controller extraction can be
 * performed incrementally without changing route registration or behavior.
 */
export const CONTROLLER_BOUNDARY = Object.freeze({
  responsibility: 'translate HTTP requests into application-service calls',
  mustNotImport: Object.freeze(['repositories', 'provider SDK clients']),
});
