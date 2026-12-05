import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Skips authentication for a route (health check, category list, webhooks). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
