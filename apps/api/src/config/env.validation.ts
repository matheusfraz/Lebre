import { plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Min, MinLength, validateSync } from 'class-validator';

/** Every environment variable the API reads. The API refuses to start if a required one is missing. */
export class EnvironmentVariables {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @Type(() => Number)
  @IsInt()
  PORT = 3000;

  /** Proxies between the client and the API (see infra/aws/README.md). 0: none, X-Forwarded-For is ignored. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  TRUST_PROXY_HOPS = 0;

  /** Sites allowed to call the API from a browser: only the admin site (the mobile app does not need CORS). Comma-separated. */
  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  /**
   * Sign-in e-mails allowed into the admin site, comma-separated. An account is admin only when it is on this list
   * AND has is_admin in the database, so a change in either one alone gives no access. Empty: nobody is admin.
   */
  @IsOptional()
  @IsString()
  ADMIN_EMAILS?: string;

  @IsString()
  @MinLength(1)
  DATABASE_URL: string;

  @IsUrl({ require_tld: false })
  SUPABASE_URL: string;

  @IsOptional()
  @IsString()
  SUPABASE_SERVICE_ROLE_KEY?: string;

  @IsString()
  SUPABASE_BUCKET_PUBLIC = 'public';

  @IsString()
  SUPABASE_BUCKET_PRIVATE = 'private';

  @IsUrl({ require_tld: false })
  ASAAS_API_URL: string;

  @IsOptional()
  @IsString()
  ASAAS_API_KEY?: string;

  @IsOptional()
  @IsString()
  ASAAS_WEBHOOK_TOKEN?: string;

  @Type(() => Number)
  @Min(0)
  SUBSCRIPTION_PRICE_STANDARD = 25;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  SUBSCRIPTION_PRICE_PLUS?: number;

  /**
   * Ways to pay through Asaas offered in the app, comma-separated: CARD, PIX. None by default: the subscription goes
   * through the stores, the same on Android and iPhone. One left out is hidden in the app and refused here; who already
   * uses it goes on.
   */
  @Matches(/^((CARD|PIX)(,(CARD|PIX))*)?$/)
  SUBSCRIPTION_METHODS = '';

  @IsOptional()
  @IsString()
  EXPO_ACCESS_TOKEN?: string;

  @IsOptional()
  @IsString()
  GOOGLE_GEOCODING_API_KEY?: string;

  /** CPF (or CNPJ) of who runs the Lebre, shown in the terms and privacy policy. Kept out of the code on purpose. */
  @IsOptional()
  @IsString()
  LEGAL_OWNER_DOCUMENT?: string;

  /** Contact address of who runs the Lebre, shown in the terms and privacy policy. */
  @IsOptional()
  @IsString()
  LEGAL_OWNER_ADDRESS?: string;

  /** Current key for sensitive fields (CPF): 32 bytes, base64. */
  @IsOptional()
  @IsString()
  DATA_ENCRYPTION_KEY?: string;

  /** Name stored with each encrypted value, so the key can be rotated. Change it when you change the key. */
  @IsString()
  @Matches(/^[a-z0-9]{1,16}$/)
  DATA_ENCRYPTION_KEY_ID = 'k1';

  /** Previous keys still needed to read old values: `id:base64,id:base64`. */
  @IsOptional()
  @IsString()
  DATA_ENCRYPTION_OLD_KEYS?: string;

  /** Sign in with Apple, to revoke the sign-in when an account is deleted (see integrations/apple). */
  @IsOptional()
  @IsString()
  APPLE_TEAM_ID?: string;

  @IsOptional()
  @IsString()
  APPLE_KEY_ID?: string;

  /** The .p8 key, on one line with literal \n between its lines. */
  @IsOptional()
  @IsString()
  APPLE_PRIVATE_KEY?: string;

  /** The app's bundle id, the audience of Apple's tokens. */
  @IsString()
  APPLE_CLIENT_ID = 'com.lebre.app';

  /**
   * The subscription in the App Store: the In-App Purchase key of App Store Connect (issuer id, key id and the .p8 key, on
   * one line with literal \n) and the app's number there (App Information > Apple ID). All of them, or none: iPhone
   * purchases stay off.
   */
  @IsOptional()
  @IsString()
  APP_STORE_ISSUER_ID?: string;

  @IsOptional()
  @IsString()
  APP_STORE_KEY_ID?: string;

  @IsOptional()
  @IsString()
  APP_STORE_PRIVATE_KEY?: string;

  @IsOptional()
  @Matches(/^\d+$/)
  APP_STORE_APP_ID?: string;

  /**
   * The subscription in Google Play: the service account (e-mail and private key) allowed in the Play Console, and who
   * the Pub/Sub notifications come from (the push service account and the audience set there). All of them, or none.
   */
  @IsOptional()
  @IsString()
  GOOGLE_PLAY_CLIENT_EMAIL?: string;

  @IsOptional()
  @IsString()
  GOOGLE_PLAY_PRIVATE_KEY?: string;

  @IsOptional()
  @IsString()
  GOOGLE_PLAY_PUSH_EMAIL?: string;

  @IsOptional()
  @IsString()
  GOOGLE_PLAY_PUSH_AUDIENCE?: string;

  @IsString()
  GOOGLE_PLAY_PACKAGE = 'com.lebre.app';

  /** Whether purchases of the stores' test environments count. App Review and TestFlight buy there. */
  @IsIn(['true', 'false'])
  STORE_TEST_PURCHASES = 'true';

  /** Accounts that can buy during the free period, to test, comma-separated. The review account always can. */
  @IsOptional()
  @IsString()
  STORE_TESTER_EMAILS?: string;

  /** App Store review account: this e-mail signs in with REVIEW_ACCOUNT_PIN instead of the e-mail code. Both or neither. */
  @IsOptional()
  @IsString()
  REVIEW_ACCOUNT_EMAIL?: string;

  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'REVIEW_ACCOUNT_PIN must be 6 digits, like the e-mail code' })
  REVIEW_ACCOUNT_PIN?: string;

  /** Separate 32-byte base64 key for the CPF lookup hash (finds the same CPF in two accounts). Never rotate it. */
  @IsOptional()
  @IsString()
  DATA_HASH_KEY?: string;
}

/** ADMIN_EMAILS as a list of lowercase e-mails. */
export function parseAdminEmails(value?: string): string[] {
  return (value ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'));
}

const is32ByteKey = (value?: string) => !!value && Buffer.from(value, 'base64').length === 32;

/** Each store works with all of its settings or is off: half of them would sell what cannot be confirmed. */
const STORE_SETTINGS = [
  ['APP_STORE_ISSUER_ID', 'APP_STORE_KEY_ID', 'APP_STORE_PRIVATE_KEY', 'APP_STORE_APP_ID'],
  ['GOOGLE_PLAY_CLIENT_EMAIL', 'GOOGLE_PLAY_PRIVATE_KEY', 'GOOGLE_PLAY_PUSH_EMAIL', 'GOOGLE_PLAY_PUSH_AUDIENCE'],
] as const;

/** Secrets the API cannot run without in production: missing ones stop the boot instead of failing later. */
function productionErrors(env: EnvironmentVariables): string[] {
  const errors: string[] = [];
  if (env.DATA_ENCRYPTION_KEY && !is32ByteKey(env.DATA_ENCRYPTION_KEY)) errors.push('DATA_ENCRYPTION_KEY: must be 32 bytes, base64');
  if (env.DATA_HASH_KEY && !is32ByteKey(env.DATA_HASH_KEY)) errors.push('DATA_HASH_KEY: must be 32 bytes, base64');
  for (const names of STORE_SETTINGS) {
    const missing = names.filter((name) => !env[name]);
    if (missing.length && missing.length < names.length)
      errors.push(`${missing.join(', ')}: missing (set all of ${names.join(', ')}, or none)`);
  }
  if (!!env.REVIEW_ACCOUNT_EMAIL !== !!env.REVIEW_ACCOUNT_PIN)
    errors.push('REVIEW_ACCOUNT_EMAIL and REVIEW_ACCOUNT_PIN: set both or neither');
  const adminEmails = parseAdminEmails(env.ADMIN_EMAILS);
  if (env.REVIEW_ACCOUNT_EMAIL && adminEmails.includes(env.REVIEW_ACCOUNT_EMAIL.trim().toLowerCase()))
    errors.push('ADMIN_EMAILS: must not contain REVIEW_ACCOUNT_EMAIL (that account signs in with a fixed PIN)');
  if (env.NODE_ENV !== 'production') return errors;

  if (!env.SUPABASE_SERVICE_ROLE_KEY) errors.push('SUPABASE_SERVICE_ROLE_KEY: required in production');
  if (!env.ASAAS_API_KEY) errors.push('ASAAS_API_KEY: required in production');
  if (!env.ASAAS_WEBHOOK_TOKEN || env.ASAAS_WEBHOOK_TOKEN.length < 32)
    errors.push('ASAAS_WEBHOOK_TOKEN: required in production, at least 32 characters');
  if (!env.DATA_ENCRYPTION_KEY) errors.push('DATA_ENCRYPTION_KEY: required in production');
  if (!env.DATA_HASH_KEY) errors.push('DATA_HASH_KEY: required in production');
  return errors;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  // Empty strings in .env mean "not set".
  const cleaned = Object.fromEntries(Object.entries(config).filter(([, v]) => v !== ''));
  const validated = plainToInstance(EnvironmentVariables, cleaned, { enableImplicitConversion: false });
  const errors = validateSync(validated, { skipMissingProperties: false });
  const details = [
    ...errors.map((e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`),
    ...(errors.length ? [] : productionErrors(validated)),
  ];
  if (details.length > 0) {
    throw new Error(`Invalid environment variables:\n${details.join('\n')}`);
  }
  return validated;
}
