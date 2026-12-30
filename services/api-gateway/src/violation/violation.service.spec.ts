import { ViolationService, ViolationEventPayload } from './violation.service';

describe('ViolationService idempotency & status transitions', () => {
  it('emits WebSocket event only on first insert and ignores duplicate event_id', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // video_sources
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 42, status: 'OPEN' }] }) // insert safety_violations
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // status history
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // 2nd call video_sources
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }), // 2nd call ON CONFLICT DO NOTHING
    };
    const mockDb: any = {
      withTransaction: jest.fn((fn) => fn(mockClient)),
      query: jest.fn(),
    };
    const mockWs: any = {
      emitViolationCreated: jest.fn(),
      emitViolationUpdated: jest.fn(),
    };

    const service = new ViolationService(mockDb, mockWs);
    const payload: ViolationEventPayload = {
      schema_version: '1.0',
      event_id: '11111111-1111-1111-1111-111111111111',
      event_type: 'violation.detected',
      timestamp: new Date().toISOString(),
      source_id: 'cam-01',
      violation_class: 'no_helmet',
      confidence: 0.85,
      bbox: { x1: 10, y1: 20, x2: 50, y2: 70 },
      frame_index: 0,
    };

    const first = await service.recordViolationEvent(payload);
    expect(first).toEqual({ inserted: true, id: 42 });
    expect(mockWs.emitViolationCreated).toHaveBeenCalledTimes(1);

    const duplicate = await service.recordViolationEvent(payload);
    expect(duplicate).toEqual({ inserted: false });
    expect(mockWs.emitViolationCreated).toHaveBeenCalledTimes(1);
  });
});
