import { Module } from '@nestjs/common';
import { ProfessionalsModule } from '../professionals/professionals.module';
import { AsaasWebhookService } from './asaas-webhook.service';
import { ChargesService } from './charges.service';
import { PixService } from './pix.service';
import { StorePurchasesService } from './store-purchases.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [ProfessionalsModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, PixService, ChargesService, AsaasWebhookService, StorePurchasesService],
  exports: [SubscriptionsService, StorePurchasesService, ChargesService, PixService, AsaasWebhookService],
})
export class SubscriptionsModule {}
