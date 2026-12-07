import { SetMetadata } from '@nestjs/common';
import type { RateLimitRule } from './rate-limiter';

export const RATE_LIMIT_KEY = 'rateLimit';
export const SKIP_RATE_LIMIT_KEY = 'skipRateLimit';

/** Extra limit for this route, per user (or per IP when signed out), on top of the default one. */
export const RateLimit = (rule: RateLimitRule) => SetMetadata(RATE_LIMIT_KEY, rule);

/** No limit at all (webhooks, which are protected by their own token). */
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);
