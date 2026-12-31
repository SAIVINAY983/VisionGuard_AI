import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import { Consumer, Kafka, KafkaConfig, Producer, SASLOptions } from 'kafkajs';
import { DetectionService } from '../detection/detection.service';
import { ViolationService } from '../violation/violation.service';

export function buildKafkaConfig(env: NodeJS.ProcessEnv = process.env): KafkaConfig {
  const brokers = (env.KAFKA_BROKERS || 'localhost:9092').split(',').map((b) => b.trim());
  const protocol = (env.KAFKA_SECURITY_PROTOCOL || 'PLAINTEXT').trim().toUpperCase();

  const config: KafkaConfig = {
    clientId: 'visionguard-api-gateway',
    brokers,
    connectionTimeout: 10000,
    requestTimeout: 30000,
    retry: { retries: 8, initialRetryTime: 500 },
  };

  if (protocol === 'SSL' || protocol === 'SASL_SSL') {
    const ssl: NonNullable<KafkaConfig['ssl']> & Record<string, any> = {
      rejectUnauthorized: true,
    };
    if (env.KAFKA_SSL_CA_LOCATION) {
      ssl.ca = [fs.readFileSync(env.KAFKA_SSL_CA_LOCATION, 'utf-8')];
    }
    if (protocol === 'SSL') {
      if (env.KAFKA_SSL_CERTIFICATE_LOCATION) {
        ssl.cert = fs.readFileSync(env.KAFKA_SSL_CERTIFICATE_LOCATION, 'utf-8');
      }
      if (env.KAFKA_SSL_KEY_LOCATION) {
        ssl.key = fs.readFileSync(env.KAFKA_SSL_KEY_LOCATION, 'utf-8');
      }
    }
    config.ssl = ssl;
  }

  if (protocol === 'SASL_SSL' || protocol === 'SASL_PLAINTEXT') {
    const rawMech = (env.KAFKA_SASL_MECHANISM || 'SCRAM-SHA-256').trim().toLowerCase();
    const mechanism =
      rawMech === 'scram-sha-512'
        ? 'scram-sha-512'
        : rawMech === 'plain'
          ? 'plain'
          : 'scram-sha-256';
    const sasl: SASLOptions = {
      mechanism,
      username: env.KAFKA_SASL_USERNAME || '',
      password: env.KAFKA_SASL_PASSWORD || '',
    } as SASLOptions;
    config.sasl = sasl;
  }

  return config;
}

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private consumer: Consumer | null = null;
  private dlqProducer: Producer | null = null;
  private connected = false;
  private processedCount = 0;
  private dlqCount = 0;

  private readonly enabled = (process.env.KAFKA_ENABLED || 'true').toLowerCase() === 'true';
  private readonly brokers = (process.env.KAFKA_BROKERS || 'localhost:9092').split(',');
  private readonly securityProtocol = (process.env.KAFKA_SECURITY_PROTOCOL || 'PLAINTEXT').trim().toUpperCase();
  private readonly groupId = process.env.KAFKA_GROUP_ID || 'visionguard-api-consumer';
  private readonly topicDetections = process.env.KAFKA_TOPIC_DETECTIONS || 'visionguard.detections';
  private readonly topicViolations = process.env.KAFKA_TOPIC_VIOLATIONS || 'visionguard.violations';
  private readonly topicSystem = process.env.KAFKA_TOPIC_SYSTEM_EVENTS || 'visionguard.system-events';
  private readonly topicDlq = process.env.KAFKA_TOPIC_DEAD_LETTER || 'visionguard.dead-letter';

  constructor(
    private readonly detectionService: DetectionService,
    private readonly violationService: ViolationService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.enabled) {
      this.logger.warn('Kafka consumer disabled via KAFKA_ENABLED=false');
      return;
    }

    const kafka = new Kafka(buildKafkaConfig(process.env));

    this.consumer = kafka.consumer({ groupId: this.groupId });
    this.dlqProducer = kafka.producer();

    await this.dlqProducer.connect();
    await this.consumer.connect();
    await this.consumer.subscribe({
      topics: [this.topicDetections, this.topicViolations, this.topicSystem],
      fromBeginning: false,
    });

    this.connected = true;
    this.logger.log(
      `Kafka consumer subscribed on brokers=${this.brokers.join(',')} protocol=${this.securityProtocol}`,
    );

    await this.consumer.run({
      eachMessage: async ({ topic, message }) => {
        const raw = message.value?.toString('utf-8') || '';
        await this.handleMessageWithRetry(topic, raw, message.key?.toString('utf-8') || '');
      },
    });
  }

  async onModuleDestroy(): Promise<void> {
    this.connected = false;
    if (this.consumer) {
      await this.consumer.disconnect();
    }
    if (this.dlqProducer) {
      await this.dlqProducer.disconnect();
    }
    this.logger.log('Kafka consumer and DLQ producer disconnected');
  }

  getStatus() {
    return {
      enabled: this.enabled,
      connected: this.connected,
      group_id: this.groupId,
      processed_count: this.processedCount,
      dlq_count: this.dlqCount,
    };
  }

  async handleMessageWithRetry(topic: string, rawPayload: string, key: string): Promise<void> {
    let parsed: any;
    try {
      parsed = JSON.parse(rawPayload);
      if (!parsed || parsed.schema_version !== '1.0' || !parsed.event_id) {
        throw new Error('Invalid event schema: missing schema_version=1.0 or event_id');
      }
    } catch (err: any) {
      this.logger.error(`Invalid message on ${topic}: ${err?.message}`);
      await this.publishDeadLetter(topic, key, rawPayload, err?.message || 'Invalid JSON/schema');
      return;
    }

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (topic === this.topicDetections) {
          await this.detectionService.recordDetectionEvent(parsed);
        } else if (topic === this.topicViolations) {
          await this.violationService.recordViolationEvent(parsed);
        } else if (topic === this.topicSystem) {
          this.logger.log(`System event [${parsed.event_type}] from ${parsed.service}: ${parsed.status}`);
        }
        this.processedCount += 1;
        return;
      } catch (err: any) {
        this.logger.warn(
          `Attempt ${attempt}/${maxAttempts} failed for event ${parsed.event_id} on ${topic}: ${err?.message}`,
        );
        if (attempt === maxAttempts) {
          await this.publishDeadLetter(topic, key, rawPayload, err?.message || 'Processing failed');
          return;
        }
        await new Promise((r) => setTimeout(r, 200 * attempt));
      }
    }
  }

  private async publishDeadLetter(
    originalTopic: string,
    key: string,
    payload: string,
    error: string,
  ): Promise<void> {
    this.dlqCount += 1;
    if (!this.dlqProducer) return;
    try {
      await this.dlqProducer.send({
        topic: this.topicDlq,
        messages: [
          {
            key: key || undefined,
            value: JSON.stringify({
              original_topic: originalTopic,
              error,
              payload,
              failed_at: new Date().toISOString(),
            }),
          },
        ],
      });
    } catch (dlqErr: any) {
      this.logger.error(`Failed to send to DLQ: ${dlqErr?.message}`);
    }
  }
}
