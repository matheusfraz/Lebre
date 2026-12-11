import { plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Min, MinLength, validateSync } from 'class-validator';

/** Every environment variable the API reads. The API refuses to start if a required one is missing. */
export class EnvironmentVariables {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @Type(() => Number)
  @IsInt()
  PORT = 3000;

  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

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
  SUBSCRIPTION_PRICE_STANDARD = 20;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  SUBSCRIPTION_PRICE_PLUS?: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  FREE_TRIAL_MONTHS = 4;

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

  /** Separate 32-byte base64 key for the CPF lookup hash (finds the same CPF in two accounts). Never rotate it. */
  @IsOptional()
  @IsString()
  DATA_HASH_KEY?: string;
}

const is32ByteKey = (value?: string) => !!value && Buffer.from(value, 'base64').length === 32;

/** Secrets the API cannot run without in production: missing ones stop the boot instead of failing later. */
function productionErrors(env: EnvironmentVariables): string[] {
  const errors: string[] = [];
  if (env.DATA_ENCRYPTION_KEY && !is32ByteKey(env.DATA_ENCRYPTION_KEY)) errors.push('DATA_ENCRYPTION_KEY: must be 32 bytes, base64');
  if (env.DATA_HASH_KEY && !is32ByteKey(env.DATA_HASH_KEY)) errors.push('DATA_HASH_KEY: must be 32 bytes, base64');
  if (env.NODE_ENV !== 'production') return errors;

  if (!env.SUPABASE_SERVICE_ROLE_KEY) errors.push('SUPABASE_SERVICE_ROLE_KEY: required in production');
  if (!env.ASAAS_API_KEY) errors.push('ASAAS_API_KEY: required in production');
  if (!env.ASAAS_WEBHOOK_TOKEN || env.ASAAS_WEBHOOK_TOKEN.length < 32) errors.push('ASAAS_WEBHOOK_TOKEN: required in production, at least 32 characters');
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
