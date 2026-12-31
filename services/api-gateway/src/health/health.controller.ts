import {
  BadGatewayException,
  Body,
  Controller,
  Get,
  HttpException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, Roles } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';
import { KafkaConsumerService } from '../kafka/kafka.service';

@Controller()
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly kafka: KafkaConsumerService,
    private readonly authService: AuthService,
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

  @Get('models/profiles')
  async getModelProfiles() {
    const infUrl = (process.env.INFERENCE_SERVICE_URL || 'http://localhost:8001').replace(/\/$/, '');
    const resp = await fetch(`${infUrl}/model/profiles`, { signal: AbortSignal.timeout(5000) });
    if (!resp.ok) {
      throw new BadGatewayException(`Inference service returned ${resp.status}`);
    }
    return resp.json();
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Post('models/switch')
  async switchModel(@Body() body: { profile_or_model: string }, @Req() req: any) {
    const infUrl = (process.env.INFERENCE_SERVICE_URL || 'http://localhost:8001').replace(/\/$/, '');
    const authHeader: string = req.headers['authorization'] || '';
    const resp = await fetch(`${infUrl}/model/switch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authHeader ? { Authorization: authHeader } : {}),
      },
      body: JSON.stringify({ profile_or_model: body?.profile_or_model }),
      signal: AbortSignal.timeout(30000),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new HttpException(data?.detail || 'Failed to switch model', resp.status);
    }
    await this.authService.recordAudit(
      req.user.sub,
      req.user.email,
      req.user.role,
      'model.switched',
      'inference_model',
      data,
      req.ip,
    );
    return data;
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Post('models/rollback')
  async rollbackModel(@Req() req: any) {
    const infUrl = (process.env.INFERENCE_SERVICE_URL || 'http://localhost:8001').replace(/\/$/, '');
    const authHeader: string = req.headers['authorization'] || '';
    const resp = await fetch(`${infUrl}/model/rollback`, {
      method: 'POST',
      headers: authHeader ? { Authorization: authHeader } : undefined,
      signal: AbortSignal.timeout(30000),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new HttpException(data?.detail || 'Failed to rollback model', resp.status);
    }
    await this.authService.recordAudit(
      req.user.sub,
      req.user.email,
      req.user.role,
      'model.rollback',
      'inference_model',
      data,
      req.ip,
    );
    return data;
  }
}
