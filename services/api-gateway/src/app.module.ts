import { Module } from '@nestjs/common';
import { AnalyticsModule } from './analytics/analytics.module';
import { DatabaseModule } from './database/database.module';
import { DetectionModule } from './detection/detection.module';
import { HealthModule } from './health/health.module';
import { KafkaModule } from './kafka/kafka.module';
import { ViolationModule } from './violation/violation.module';
import { WebsocketModule } from './websocket/websocket.module';

@Module({
  imports: [
    DatabaseModule,
    WebsocketModule,
    DetectionModule,
    ViolationModule,
    AnalyticsModule,
    KafkaModule,
    HealthModule,
  ],
})
export class AppModule {}
