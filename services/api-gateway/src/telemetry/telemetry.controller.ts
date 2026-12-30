import { Controller, Get } from '@nestjs/common';
import { KafkaConsumerService } from '../kafka/kafka.service';

@Controller('telemetry')
export class TelemetryController {
  private readonly infUrl = (process.env.INFERENCE_SERVICE_URL || 'http://localhost:8001').replace(
    /\/$/,
    '',
  );

  constructor(private readonly kafka: KafkaConsumerService) {}

  @Get()
  async getTelemetry() {
    let inferenceTelemetry: Record<string, any> | null = null;
    try {
      const resp = await fetch(`${this.infUrl}/telemetry`, {
        signal: AbortSignal.timeout(2500),
      });
      if (resp.ok) {
        inferenceTelemetry = await resp.json();
      }
    } catch {
      inferenceTelemetry = null;
    }

    return {
      timestamp: new Date().toISOString(),
      inference: inferenceTelemetry,
      gateway_kafka: this.kafka.getStatus(),
    };
  }
}
