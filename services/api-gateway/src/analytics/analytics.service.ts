import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly db: DatabaseService) {}

  async getSummary() {
    const [detCountRes, violStatusRes, violClassRes, sourceCountRes] = await Promise.all([
      this.db.query<{ total: string; avg_inf_ms: string }>(
        `SELECT COUNT(*) AS total, COALESCE(AVG(inference_ms), 0) AS avg_inf_ms FROM detection_events`,
      ),
      this.db.query<{ status: string; count: string }>(
        `SELECT status, COUNT(*) AS count FROM safety_violations GROUP BY status`,
      ),
      this.db.query<{ violation_class: string; count: string }>(
        `SELECT violation_class, COUNT(*) AS count FROM safety_violations GROUP BY violation_class ORDER BY count DESC`,
      ),
      this.db.query<{ total: string }>(
        `SELECT COUNT(*) AS total FROM video_sources WHERE is_active = TRUE`,
      ),
    ]);

    const byStatus: Record<string, number> = { OPEN: 0, ACKNOWLEDGED: 0, RESOLVED: 0 };
    for (const r of violStatusRes.rows) {
      byStatus[r.status] = Number(r.count);
    }

    const byClass: Record<string, number> = {};
    for (const r of violClassRes.rows) {
      byClass[r.violation_class] = Number(r.count);
    }

    const totalViolations = Object.values(byStatus).reduce((a, b) => a + b, 0);

    return {
      total_detection_events: Number(detCountRes.rows[0]?.total || 0),
      mean_inference_ms: Number(Number(detCountRes.rows[0]?.avg_inf_ms || 0).toFixed(3)),
      total_violations: totalViolations,
      violations_by_status: byStatus,
      violations_by_class: byClass,
      active_sources: Number(sourceCountRes.rows[0]?.total || 0),
    };
  }

  async getTrends(hours = 24) {
    const clampedHours = Math.min(Math.max(1, Number(hours) || 24), 168);
    const res = await this.db.query<{
      bucket: string;
      violation_class: string;
      count: string;
    }>(
      `SELECT
         date_trunc('hour', detected_at) AS bucket,
         violation_class,
         COUNT(*) AS count
       FROM safety_violations
       WHERE detected_at >= NOW() - ($1 || ' hours')::interval
       GROUP BY bucket, violation_class
       ORDER BY bucket ASC`,
      [clampedHours],
    );

    return {
      window_hours: clampedHours,
      points: res.rows.map((r) => ({
        bucket: r.bucket,
        violation_class: r.violation_class,
        count: Number(r.count),
      })),
    };
  }
}
