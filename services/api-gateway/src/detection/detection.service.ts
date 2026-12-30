import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface DetectionEventPayload {
  schema_version: string;
  event_id: string;
  event_type: string;
  timestamp: string;
  source_id: string;
  job_id?: string | null;
  frame_index: number;
  backend: string;
  inference_ms: number;
  total_ms: number;
  detection_count: number;
  detections: any[];
}

@Injectable()
export class DetectionService {
  constructor(private readonly db: DatabaseService) {}

  async recordDetectionEvent(evt: DetectionEventPayload): Promise<boolean> {
    return this.db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO video_sources (source_id, name, source_type)
         VALUES ($1, $1, 'camera')
         ON CONFLICT (source_id) DO NOTHING`,
        [evt.source_id],
      );

      if (evt.job_id) {
        await client.query(
          `INSERT INTO inference_jobs (job_id, source_id, status, frames_processed, detections_total)
           VALUES ($1, $2, 'COMPLETED', 1, $3)
           ON CONFLICT (job_id) DO UPDATE
           SET frames_processed = inference_jobs.frames_processed + 1,
               detections_total = inference_jobs.detections_total + EXCLUDED.detections_total,
               updated_at = NOW()`,
          [evt.job_id, evt.source_id, evt.detection_count],
        );
      }

      const res = await client.query(
        `INSERT INTO detection_events (
           event_id, source_id, job_id, frame_index, backend,
           inference_ms, total_ms, detection_count, detections, detected_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
         ON CONFLICT (event_id) DO NOTHING
         RETURNING id`,
        [
          evt.event_id,
          evt.source_id,
          evt.job_id || null,
          evt.frame_index ?? 0,
          evt.backend,
          evt.inference_ms,
          evt.total_ms,
          evt.detection_count,
          JSON.stringify(evt.detections || []),
          evt.timestamp,
        ],
      );
      return (res.rowCount ?? 0) > 0;
    });
  }
}
