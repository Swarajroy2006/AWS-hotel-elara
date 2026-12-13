/**
 * Domain-model boundary.
 *
 * Persistence records are currently normalized by services and repository
 * adapters. This explicit boundary prevents model objects from being confused
 * with DynamoDB items while the repository refactor is still staged.
 */
export const MODEL_BOUNDARY = Object.freeze({
  responsibility: 'describe domain data and invariants',
  persistenceIndependent: true,
});
