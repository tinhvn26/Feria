import { SetMetadata } from '@nestjs/common';

export const WITHOUT_TWO_FACTOR = 'identity:allow-without-two-factor';

/** For routes about the caller's own account, which an administrator needs to set up two-factor sign-in. */
export const AllowWithoutTwoFactor = () => SetMetadata(WITHOUT_TWO_FACTOR, true);
