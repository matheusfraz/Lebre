import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from 'jose';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/database/prisma.service';
import { SupabaseAuthAdminService } from '../../src/integrations/supabase/supabase-auth-admin.service';
import { SupabaseStorageService } from '../../src/integrations/supabase/supabase-storage.service';
import { AppleAuthService } from '../../src/integrations/apple/apple-auth.service';
import { AsaasService } from '../../src/integrations/asaas/asaas.service';
import { AppStoreService } from '../../src/integrations/stores/app-store.service';
import { GooglePlayService } from '../../src/integrations/stores/google-play.service';
import { ExpoPushService } from '../../src/integrations/expo-push/expo-push.service';
import { CepService } from '../../src/integrations/cep/cep.service';
import { AuthService } from '../../src/modules/auth/auth.service';
import { SchedulerService } from '../../src/modules/jobs/scheduler.service';
import { FakeAppleAuthService } from './fake-apple';
import { FakeAppStoreService } from './fake-app-store';
import { FakeAsaasService } from './fake-asaas';
import { FakeAuthAdminService } from './fake-auth-admin';
import { FakeCepService } from './fake-cep';
import { FakeExpoPushService } from './fake-expo-push';
import { FakeGooglePlayService } from './fake-google-play';
import { FakeStorageService } from './fake-storage';
import { TEST_SUPABASE_URL } from './test-env';

const KEY_ID = 'lebre-test-key';

export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
  /** A Supabase-like access token for this user id, signed with the test key. `claims` adds e.g. the e-mail or a confirmed phone. */
  tokenFor(userId: string, claims?: TokenClaims): Promise<string>;
  /** Same claims, signed with a key the API does not trust. */
  foreignToken(userId: string): Promise<string>;
  /** Request builder with the user's bearer token already set. */
  as(userId: string, claims?: TokenClaims): Promise<AuthedAgent>;
  close(): Promise<void>;
}

/**
 * Claims Supabase Auth puts in the token: the sign-in e-mail, the phone once confirmed by SMS (digits, no "+"),
 * and the provider's profile (Google's name) in `user_metadata`.
 */
export interface TokenClaims {
  email?: string;
  /** `aal2` once the session passed the authenticator app code (MFA). */
  aal?: string;
  phone?: string;
  user_metadata?: Record<string, unknown>;
}

/**
 * What an admin's token carries on the admin site: an e-mail on ADMIN_EMAILS (see test-env.ts) and the second
 * step done. The account also needs is_admin (Fixtures.admin).
 */
export const ADMIN_CLAIMS: TokenClaims = { email: 'admin@teste.lebre.invalid', aal: 'aal2' };

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
export type AuthedAgent = Record<Method, (path: string) => request.Test>;

/**
 * Boots the real AppModule with these test-only changes: Supabase Storage, the Supabase Auth admin API, Apple's sign-in endpoints, the CEP lookup, Expo Push, Asaas and the stores are faked, scheduled jobs are off
 * (they would change orders and bookings under the tests) and the auth service trusts a local test key
 * instead of fetching Supabase's public keys. Everything else (guards, validation, services, Postgres) is real.
 */
export async function createTestApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SupabaseStorageService)
    .useClass(FakeStorageService)
    .overrideProvider(SupabaseAuthAdminService)
    .useClass(FakeAuthAdminService)
    .overrideProvider(CepService)
    .useClass(FakeCepService)
    .overrideProvider(AsaasService)
    .useClass(FakeAsaasService)
    .overrideProvider(ExpoPushService)
    .useClass(FakeExpoPushService)
    .overrideProvider(AppleAuthService)
    .useClass(FakeAppleAuthService)
    .overrideProvider(AppStoreService)
    .useClass(FakeAppStoreService)
    .overrideProvider(GooglePlayService)
    .useClass(FakeGooglePlayService)
    .overrideProvider(SchedulerService)
    .useValue({})
    .compile();

  const app = moduleRef.createNestApplication({ logger: false });
  // Same pipe as main.ts.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.init();

  const trusted = await newKey();
  const untrusted = await newKey();
  // The token check itself stays real; only where the public key comes from changes.
  app.get<AuthService, { jwks: unknown }>(AuthService).jwks = createLocalJWKSet({ keys: [trusted.publicJwk] });

  const server = app.getHttpServer();
  const tokenFor = (userId: string, claims?: TokenClaims) => sign(userId, trusted.privateKey, claims);

  return {
    app,
    prisma: app.get(PrismaService),
    tokenFor,
    foreignToken: (userId) => sign(userId, untrusted.privateKey),
    async as(userId, claims) {
      const auth = `Bearer ${await tokenFor(userId, claims)}`;
      const agent = request(server);
      const methods: Method[] = ['get', 'post', 'patch', 'put', 'delete'];
      return Object.fromEntries(methods.map((m) => [m, (path: string) => agent[m](path).set('Authorization', auth)])) as AuthedAgent;
    },
    close: () => app.close(),
  };
}

async function newKey(): Promise<{ privateKey: CryptoKey; publicJwk: JWK }> {
  const { privateKey, publicKey } = await generateKeyPair('ES256', { extractable: true });
  const publicJwk = { ...(await exportJWK(publicKey)), kid: KEY_ID, alg: 'ES256', use: 'sig' };
  return { privateKey, publicJwk };
}

function sign(userId: string, key: CryptoKey, claims: TokenClaims = {}): Promise<string> {
  return new SignJWT({ role: 'authenticated', ...claims })
    .setProtectedHeader({ alg: 'ES256', kid: KEY_ID })
    .setSubject(userId)
    .setIssuer(`${TEST_SUPABASE_URL}/auth/v1`)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key);
}
