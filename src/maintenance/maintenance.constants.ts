export const MAINTENANCE_REDIS = Symbol('MAINTENANCE_REDIS');

export const MAINTENANCE_EXEMPT_PATHS = ['/health', '/maintenance'] as const;

export const MAINTENANCE_MESSAGE =
  'Noom is temporarily unavailable while maintenance is in progress.';
