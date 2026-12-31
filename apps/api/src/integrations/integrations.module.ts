import { Global, Module } from '@nestjs/common';
import { AppleAuthService } from './apple/apple-auth.service';
import { AsaasService } from './asaas/asaas.service';
import { CepService } from './cep/cep.service';
import { EncryptionService } from './crypto/encryption.service';
import { ExpoPushService } from './expo-push/expo-push.service';
import { GeocodingService } from './geocoding/geocoding.service';
import { AppStoreService } from './stores/app-store.service';
import { GooglePlayService } from './stores/google-play.service';
import { SupabaseAuthAdminService } from './supabase/supabase-auth-admin.service';
import { SupabaseStorageService } from './supabase/supabase-storage.service';

const providers = [
  SupabaseStorageService,
  SupabaseAuthAdminService,
  AsaasService,
  ExpoPushService,
  GeocodingService,
  EncryptionService,
  CepService,
  AppleAuthService,
  AppStoreService,
  GooglePlayService,
];

@Global()
@Module({
  providers,
  exports: providers,
})
export class IntegrationsModule {}
