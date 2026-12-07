import { Module } from '@nestjs/common';
import { ProfessionalsModule } from '../professionals/professionals.module';
import { AsaasWebhookService } from './asaas-webhook.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [ProfessionalsModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, AsaasWebhookService],
  exports: [SubscriptionsService, AsaasWebhookService],
})
export class SubscriptionsModule {}
