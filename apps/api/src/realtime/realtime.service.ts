import { Injectable } from '@nestjs/common';
import { RealtimeGateway, userRoom } from './realtime.gateway';

export type RealtimeEvent =
  | 'order.updated'
  | 'order.available'
  | 'quote.created'
  | 'quote.updated'
  | 'booking.updated'
  | 'message.created'
  | 'notification.created'
  | 'account.updated';

@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  emitToUsers(userIds: string[], event: RealtimeEvent, payload: unknown): void {
    if (!this.gateway.server || userIds.length === 0) return;
    this.gateway.server.to(userIds.map(userRoom)).emit(event, payload);
  }

  /** Closes every open socket of a user (account deleted or banned). */
  disconnectUser(userId: string): void {
    this.gateway.server?.in(userRoom(userId)).disconnectSockets(true);
  }
}
