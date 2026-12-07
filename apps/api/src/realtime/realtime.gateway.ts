import { Logger, OnModuleDestroy } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { RateLimiter } from '../common/rate-limit/rate-limiter';
import { BusinessRules } from '../config/business-rules';
import { AuthService } from '../modules/auth/auth.service';

export const userRoom = (userId: string) => `user:${userId}`;

/** setTimeout accepts at most ~24.8 days. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/**
 * Socket.IO gateway. The app connects with its Supabase token (`auth.token`);
 * each socket joins only its own user room, and the API emits to the rooms of
 * the people involved in each event. The app sends no events.
 * The socket is closed when its token expires; the app reconnects with a fresh token
 * and refetches through REST.
 */
@WebSocketGateway({ cors: { origin: true } })
export class RealtimeGateway implements OnGatewayConnection, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly handshakes = new RateLimiter();

  @WebSocketServer()
  server: Server;

  constructor(private readonly auth: AuthService) {}

  async handleConnection(socket: Socket): Promise<void> {
    try {
      // Fly.io sets Fly-Client-IP itself (the client cannot forge it); elsewhere use the socket address.
      const ip = (socket.handshake.headers['fly-client-ip'] as string | undefined) ?? socket.handshake.address;
      if (this.handshakes.hit(`ip:${ip}`, BusinessRules.RATE_LIMITS.SOCKET_HANDSHAKE) > 0) throw new Error('too many connections');

      const token = (socket.handshake.auth as { token?: string } | undefined)?.token;
      if (!token) throw new Error('missing token');
      const { user, expiresAt } = await this.auth.authenticateSession(token);
      socket.data.userId = user.id;
      await socket.join(userRoom(user.id));

      const timer = setTimeout(() => socket.disconnect(true), Math.min(Math.max(0, expiresAt.getTime() - Date.now()), MAX_TIMEOUT_MS));
      socket.once('disconnect', () => clearTimeout(timer));
    } catch (error) {
      this.logger.debug(`Socket rejected: ${String(error)}`);
      socket.disconnect(true);
    }
  }

  onModuleDestroy(): void {
    this.handshakes.stop();
  }
}
