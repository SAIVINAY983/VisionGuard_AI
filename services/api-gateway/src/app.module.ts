import { Module } from '@nestjs/common';
import { AnalyticsModule } from './analytics/analytics.module';
import { AnnotationModule } from './annotation/annotation.module';
import { AuthModule } from './auth/auth.module';
import { CameraModule } from './camera/camera.module';
import { DatabaseModule } from './database/database.module';
import { DemoModule } from './demo/demo.module';
import { DetectionModule } from './detection/detection.module';
import { HealthModule } from './health/health.module';
import { KafkaModule } from './kafka/kafka.module';
import { ReportModule } from './report/report.module';
import { RuleModule } from './rule/rule.module';
import { TelemetryModule } from './telemetry/telemetry.module';
import { ViolationModule } from './violation/violation.module';
import { WebsocketModule } from './websocket/websocket.module';
import { ZoneModule } from './zone/zone.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    DemoModule,
    WebsocketModule,
    DetectionModule,
    ViolationModule,
    AnalyticsModule,
    AnnotationModule,
    ReportModule,
    CameraModule,
    ZoneModule,
    RuleModule,
    TelemetryModule,
    KafkaModule,
    HealthModule,
  ],
})
export class AppModule {}
