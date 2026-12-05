import { Injectable } from '@nestjs/common';
import { RealtimeGateway, userRoom } from './realtime.gateway';

export type RealtimeEvent =
  | 'order.updated'
  | 'order.available'
  | 'quote.created'
  | 'quote.updated'
  | 'booking.updated'
  | 'message.created';

@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  emitToUsers(userIds: string[], event: RealtimeEvent, payload: unknown): void {
    if (!this.gateway.server || userIds.length === 0) return;
    this.gateway.server.to(userIds.map(userRoom)).emit(event, payload);
  }
}
