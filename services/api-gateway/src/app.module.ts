import { Module } from '@nestjs/common';
import { AnalyticsModule } from './analytics/analytics.module';
import { CameraModule } from './camera/camera.module';
import { DatabaseModule } from './database/database.module';
import { DetectionModule } from './detection/detection.module';
import { HealthModule } from './health/health.module';
import { KafkaModule } from './kafka/kafka.module';
import { RuleModule } from './rule/rule.module';
import { TelemetryModule } from './telemetry/telemetry.module';
import { ViolationModule } from './violation/violation.module';
import { WebsocketModule } from './websocket/websocket.module';
import { ZoneModule } from './zone/zone.module';

@Module({
  imports: [
    DatabaseModule,
    WebsocketModule,
    DetectionModule,
    ViolationModule,
    AnalyticsModule,
    CameraModule,
    ZoneModule,
    RuleModule,
    TelemetryModule,
    KafkaModule,
    HealthModule,
  ],
})
export class AppModule {}
