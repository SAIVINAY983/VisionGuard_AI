import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { KafkaConsumerService } from '../kafka/kafka.service';

@Controller()
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly kafka: KafkaConsumerService,
  ) {}

  @Get('health')
  async health() {
    const dbOk = await this.db.healthCheck();
    return {
      status: dbOk ? 'ok' : 'degraded',
      service: 'visionguard-api-gateway',
      database: dbOk ? 'up' : 'down',
    };
  }

  @Get('system/status')
  async systemStatus() {
    const dbOk = await this.db.healthCheck();
    const kafkaStatus = this.kafka.getStatus();

    let inferenceHealth: Record<string, any> = { status: 'unknown' };
    const infUrl = process.env.INFERENCE_SERVICE_URL;
    if (infUrl) {
      try {
        const resp = await fetch(`${infUrl.replace(/\/$/, '')}/health`, {
          signal: AbortSignal.timeout(2000),
        });
        inferenceHealth = await resp.json();
      } catch (err: any) {
        inferenceHealth = { status: 'unreachable', error: err?.message };
      }
    }

    return {
      service: 'visionguard-api-gateway',
      timestamp: new Date().toISOString(),
      database: { connected: dbOk },
      kafka: kafkaStatus,
      inference_service: inferenceHealth,
    };
  }
}
