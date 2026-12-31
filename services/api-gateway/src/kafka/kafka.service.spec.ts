import { buildKafkaConfig, KafkaConsumerService } from './kafka.service';

describe('KafkaConsumerService validation & DLQ routing', () => {
  it('routes invalid JSON or missing schema_version to dead-letter queue', async () => {
    const mockDet: any = { recordDetectionEvent: jest.fn() };
    const mockViol: any = { recordViolationEvent: jest.fn() };
    const svc = new KafkaConsumerService(mockDet, mockViol);
    const dlqSpy = jest.spyOn(svc as any, 'publishDeadLetter').mockResolvedValue(undefined);

    await svc.handleMessageWithRetry('visionguard.violations', '{bad-json', 'k1');
    await svc.handleMessageWithRetry(
      'visionguard.violations',
      JSON.stringify({ schema_version: '2.0', event_id: 'abc' }),
      'k2',
    );

    expect(dlqSpy).toHaveBeenCalledTimes(2);
    expect(mockViol.recordViolationEvent).not.toHaveBeenCalled();
  });

  it('builds PLAINTEXT config by default and SASL_SSL with TLS verification', () => {
    const localCfg = buildKafkaConfig({ KAFKA_BROKERS: 'kafka:9092' } as NodeJS.ProcessEnv);
    expect(localCfg.brokers).toEqual(['kafka:9092']);
    expect(localCfg.ssl).toBeUndefined();
    expect(localCfg.sasl).toBeUndefined();

    const cloudCfg = buildKafkaConfig({
      KAFKA_BROKERS: 'broker.aivencloud.com:26926',
      KAFKA_SECURITY_PROTOCOL: 'SASL_SSL',
      KAFKA_SASL_MECHANISM: 'SCRAM-SHA-256',
      KAFKA_SASL_USERNAME: 'avnadmin',
      KAFKA_SASL_PASSWORD: 'test-placeholder-value',
    } as NodeJS.ProcessEnv);
    expect(cloudCfg.ssl).toEqual({ rejectUnauthorized: true });
    expect(cloudCfg.sasl).toEqual({
      mechanism: 'scram-sha-256',
      username: 'avnadmin',
      password: 'test-placeholder-value',
    });
  });
});
