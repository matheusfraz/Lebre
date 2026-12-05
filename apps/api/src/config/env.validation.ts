import { plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUrl, Min, MinLength, validateSync } from 'class-validator';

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

  @IsOptional()
  @IsString()
  DATA_ENCRYPTION_KEY?: string;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  // Empty strings in .env mean "not set".
  const cleaned = Object.fromEntries(Object.entries(config).filter(([, v]) => v !== ''));
  const validated = plainToInstance(EnvironmentVariables, cleaned, { enableImplicitConversion: false });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors.map((e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`);
    throw new Error(`Invalid environment variables:\n${details.join('\n')}`);
  }
  return validated;
}
