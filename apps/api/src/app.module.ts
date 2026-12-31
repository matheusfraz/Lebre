import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health.controller';
import { IntegrationsModule } from './integrations/integrations.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { CitiesModule } from './modules/cities/cities.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { LegalModule } from './modules/legal/legal.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrdersModule } from './modules/orders/orders.module';
import { ProfessionalsModule } from './modules/professionals/professionals.module';
import { QuotesModule } from './modules/quotes/quotes.module';
import { RankingModule } from './modules/ranking/ranking.module';
import { SafetyModule } from './modules/safety/safety.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { UsersModule } from './modules/users/users.module';
import { RealtimeModule } from './realtime/realtime.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    IntegrationsModule,
    AuthModule,
    RealtimeModule,
    NotificationsModule,
    UsersModule,
    LegalModule,
    CategoriesModule,
    CitiesModule,
    ProfessionalsModule,
    RankingModule,
    OrdersModule,
    QuotesModule,
    BookingsModule,
    ReviewsModule,
    ConversationsModule,
    SubscriptionsModule,
    SafetyModule,
    FeedbackModule,
    AdminModule,
    JobsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
