import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** iPhone: without it the notification arrives silent. On Android the sound belongs to the channel. */
  sound?: 'default';
  /** Android: `high` wakes a sleeping phone instead of waiting for its next window. */
  priority?: 'default' | 'normal' | 'high';
  /** Android: must be a channel the app created (apps/mobile/src/lib/push.ts), or nothing is shown. */
  channelId?: string;
}

export interface PushTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  // The known error codes, listed for whoever reads this; Expo may send others.
  // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
  details?: { error?: 'DeviceNotRegistered' | 'MessageTooBig' | 'MessageRateExceeded' | string };
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_BATCH = 100;
const TIMEOUT_MS = 10_000;

/** Sends push notifications through Expo Push (FCM and APNs). */
@Injectable()
export class ExpoPushService {
  private readonly logger = new Logger(ExpoPushService.name);
  private readonly accessToken?: string;

  constructor(config: ConfigService) {
    this.accessToken = config.get<string>('EXPO_ACCESS_TOKEN');
  }

  /** Returns one ticket per message, in the same order. */
  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    const tickets: PushTicket[] = [];
    for (let i = 0; i < messages.length; i += MAX_BATCH) {
      const batch = messages.slice(i, i + MAX_BATCH);
      try {
        const response = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
          },
          body: JSON.stringify(batch),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const json = (await response.json()) as { data?: PushTicket[] };
        tickets.push(...(json.data ?? batch.map(() => ({ status: 'error' as const, message: `HTTP ${response.status}` }))));
      } catch (error) {
        this.logger.error(`Expo push request failed: ${String(error)}`);
        tickets.push(...batch.map(() => ({ status: 'error' as const, message: String(error) })));
      }
    }
    return tickets;
  }
}
