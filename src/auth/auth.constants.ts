export const AUTH_INSTANCE = Symbol('AUTH_INSTANCE');

/** Where `req.user` is parked once a guard has resolved the session. */
export const REQUEST_USER_KEY = 'user' as const;
