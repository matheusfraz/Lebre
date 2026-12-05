import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** AES-256-GCM encryption for sensitive fields stored in the database (CPF). */
@Injectable()
export class EncryptionService {
  private readonly key?: Buffer;

  constructor(config: ConfigService) {
    const raw = config.get<string>('DATA_ENCRYPTION_KEY');
    this.key = raw ? Buffer.from(raw, 'base64') : undefined;
  }

  encrypt(plain: string): string {
    const key = this.requireKey();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), encrypted].map((b) => b.toString('base64')).join('.');
  }

  decrypt(payload: string): string {
    const key = this.requireKey();
    const [iv, tag, data] = payload.split('.').map((p) => Buffer.from(p, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  }

  private requireKey(): Buffer {
    if (!this.key || this.key.length !== 32) {
      throw new InternalServerErrorException('DATA_ENCRYPTION_KEY must be a 32-byte base64 value');
    }
    return this.key;
  }
}
