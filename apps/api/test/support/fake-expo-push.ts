import type { PushMessage, PushTicket } from '../../src/integrations/expo-push/expo-push.service';

/** Records what would ring each phone. A token in `errors` is refused with that Expo error code. */
export class FakeExpoPushService {
  readonly sent: PushMessage[] = [];
  readonly errors = new Map<string, string>();

  send(messages: PushMessage[]): Promise<PushTicket[]> {
    return Promise.resolve(
      messages.map((m) => {
        const error = this.errors.get(m.to);
        if (error) return { status: 'error', message: error, details: { error } };
        this.sent.push(m);
        return { status: 'ok', id: m.to };
      }),
    );
  }

  to(token: string): PushMessage[] {
    return this.sent.filter((m) => m.to === token);
  }
}
