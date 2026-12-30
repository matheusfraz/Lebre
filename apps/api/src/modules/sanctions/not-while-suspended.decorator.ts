import { SetMetadata } from '@nestjs/common';

export const NOT_WHILE_SUSPENDED_KEY = 'notWhileSuspended';

/** Refuses the route to an account suspended by the admin: what starts new work (orders, quotes, new chats). */
export const NotWhileSuspended = () => SetMetadata(NOT_WHILE_SUSPENDED_KEY, true);
