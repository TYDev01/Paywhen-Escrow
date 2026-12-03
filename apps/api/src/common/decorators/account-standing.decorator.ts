import { SetMetadata } from "@nestjs/common";

export const ACCOUNT_STANDING_KEY = "requireAccountStanding";

/**
 * Requires an ACTIVE (not restricted) account with a verified email address.
 * Applied to actions that create obligations or move money: creating, claiming,
 * accepting and paying escrows, inviting buyers, funding the wallet.
 */
export const RequireGoodStanding = () => SetMetadata(ACCOUNT_STANDING_KEY, true);
