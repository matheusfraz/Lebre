import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

/**
 * AES-256-GCM encryption for sensitive fields stored in the database (CPF).
 *
 * Stored format: `<keyId>.<iv>.<tag>.<data>` (base64 parts). The key id lets the key be rotated:
 * set a new DATA_ENCRYPTION_KEY and DATA_ENCRYPTION_KEY_ID, and move the old key to
 * DATA_ENCRYPTION_OLD_KEYS so old values can still be read. A context (for example the user id)
 * is bound to the value as additional authenticated data, so a value copied to another row fails to decrypt.
 * Values written before key ids existed (`<iv>.<tag>.<data>`, no context) are still read with the current key.
 */
@Injectable()
export class EncryptionService {
  private readonly keyId: string;
  private readonly keys = new Map<string, Buffer>();
  private readonly hashKey?: Buffer;

  constructor(config: ConfigService) {
    this.keyId = config.get<string>('DATA_ENCRYPTION_KEY_ID', 'k1');
    const current = config.get<string>('DATA_ENCRYPTION_KEY');
    if (current) this.keys.set(this.keyId, Buffer.from(current, 'base64'));
    for (const entry of (config.get<string>('DATA_ENCRYPTION_OLD_KEYS') ?? '').split(',').filter(Boolean)) {
      const [id, value] = entry.split(':');
      if (id && value && !this.keys.has(id)) this.keys.set(id.trim(), Buffer.from(value.trim(), 'base64'));
    }
    const hashKey = config.get<string>('DATA_HASH_KEY');
    this.hashKey = hashKey ? Buffer.from(hashKey, 'base64') : undefined;
  }

  encrypt(plain: string, context: string): string {
    const key = this.requireKey(this.keyId);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(context, 'utf8'));
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [this.keyId, ...[iv, cipher.getAuthTag(), encrypted].map((b) => b.toString('base64'))].join('.');
  }

  decrypt(payload: string, context: string): string {
    const parts = payload.split('.');
    const legacy = parts.length === 3;
    const [keyId, iv, tag, data] = legacy ? [this.keyId, ...parts] : parts;
    const decipher = createDecipheriv('aes-256-gcm', this.requireKey(keyId), Buffer.from(iv, 'base64'));
    if (!legacy) decipher.setAAD(Buffer.from(context, 'utf8'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  }

  /** True when the value was written with an older key (or the old format) and should be re-encrypted. */
  needsReencryption(payload: string): boolean {
    return !payload.startsWith(`${this.keyId}.`);
  }

  /**
   * Deterministic keyed hash (HMAC-SHA256) to find equal values without decrypting them,
   * e.g. the same CPF on two accounts. Uses its own key, which must never change.
   */
  lookupHash(value: string, purpose: string): string {
    if (!this.hashKey || this.hashKey.length !== 32) {
      throw new InternalServerErrorException('DATA_HASH_KEY must be a 32-byte base64 value');
    }
    return createHmac('sha256', this.hashKey).update(`${purpose}:${value}`).digest('hex');
  }

  private requireKey(id: string): Buffer {
    const key = this.keys.get(id);
    if (!key || key.length !== 32) {
      throw new InternalServerErrorException(`Encryption key "${id}" is missing or is not a 32-byte base64 value`);
    }
    return key;
  }
}
