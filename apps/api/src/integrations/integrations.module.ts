import { Global, Module } from '@nestjs/common';
import { AsaasService } from './asaas/asaas.service';
import { EncryptionService } from './crypto/encryption.service';
import { ExpoPushService } from './expo-push/expo-push.service';
import { GeocodingService } from './geocoding/geocoding.service';
import { SupabaseStorageService } from './supabase/supabase-storage.service';

const providers = [SupabaseStorageService, AsaasService, ExpoPushService, GeocodingService, EncryptionService];

@Global()
@Module({
  providers,
  exports: providers,
})
export class IntegrationsModule {}
