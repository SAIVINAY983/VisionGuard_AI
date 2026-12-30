import { KafkaConsumerService } from './kafka.service';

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
});
