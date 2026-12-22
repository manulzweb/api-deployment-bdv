/** Minutes a password recovery link stays valid. It works only once. */
export const RESET_LINK_TTL_MINUTES = 15;

/**
 * Hours the link sent to a new account (HU-21) stays valid. Longer than the
 * recovery link because the user did not ask for it and may read it a day or
 * two later; it is the same single-use token.
 */
export const INVITATION_LINK_TTL_HOURS = 48;
