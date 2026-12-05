import { Logger } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../modules/auth/auth.service';

export const userRoom = (userId: string) => `user:${userId}`;

/**
 * Socket.IO gateway. The app connects with its Supabase token (`auth.token`);
 * each socket joins only its own user room, and the API emits to the rooms of
 * the people involved in each event. On reconnect the app refetches through REST.
 */
@WebSocketGateway({ cors: { origin: true } })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(private readonly auth: AuthService) {}

  async handleConnection(socket: Socket): Promise<void> {
    try {
      const token = (socket.handshake.auth as { token?: string } | undefined)?.token;
      if (!token) throw new Error('missing token');
      const user = await this.auth.authenticate(token);
      socket.data.userId = user.id;
      await socket.join(userRoom(user.id));
    } catch (error) {
      this.logger.debug(`Socket rejected: ${String(error)}`);
      socket.disconnect(true);
    }
  }
}
