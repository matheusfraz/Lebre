import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';

export type Tx = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({ connectionString: config.getOrThrow<string>('DATABASE_URL') }),
      // Never sent to anyone, not even the owner. Code that needs them asks with `omit: { cpfEncrypted: false }` or `select`.
      omit: { professionalProfile: { cpfEncrypted: true, cpfHash: true }, user: { appleRefreshToken: true } },
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Runs `fn` only if this instance gets the Postgres advisory lock `key`.
   * Used by scheduled jobs so that only one API instance runs each cycle.
   */
  async withAdvisoryLock<T>(key: number, fn: () => Promise<T>): Promise<T | undefined> {
    return this.$transaction(
      async (tx) => {
        const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${key}) AS locked`;
        if (!locked) return undefined;
        return fn();
      },
      { timeout: 55_000 },
    );
  }
}
