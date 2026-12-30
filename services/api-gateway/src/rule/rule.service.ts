import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface UpsertRuleDto {
  rule_id?: string;
  helmet_required?: boolean;
  vest_required?: boolean;
  restricted_zone_enabled?: boolean;
  max_occupancy?: number | null;
  persistent_duration_sec?: number;
  confidence_threshold?: number;
  cooldown_seconds?: number;
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

@Injectable()
export class RuleService {
  private readonly infUrl = (process.env.INFERENCE_SERVICE_URL || 'http://localhost:8001').replace(
    /\/$/,
    '',
  );

  constructor(private readonly db: DatabaseService) {}

  async list() {
    const res = await this.db.query(`SELECT * FROM safety_rules ORDER BY updated_at DESC`);
    return res.rows;
  }

  async upsert(cameraId: string, dto: UpsertRuleDto) {
    const ruleId = dto.rule_id || `rule-${cameraId}`;
    const res = await this.db.query(
      `INSERT INTO safety_rules (
         rule_id, camera_id, helmet_required, vest_required, restricted_zone_enabled,
         max_occupancy, persistent_duration_sec, confidence_threshold, cooldown_seconds, severity
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (rule_id) DO UPDATE
       SET helmet_required = EXCLUDED.helmet_required,
           vest_required = EXCLUDED.vest_required,
           restricted_zone_enabled = EXCLUDED.restricted_zone_enabled,
           max_occupancy = EXCLUDED.max_occupancy,
           persistent_duration_sec = EXCLUDED.persistent_duration_sec,
           confidence_threshold = EXCLUDED.confidence_threshold,
           cooldown_seconds = EXCLUDED.cooldown_seconds,
           severity = EXCLUDED.severity,
           updated_at = NOW()
       RETURNING *`,
      [
        ruleId,
        cameraId,
        dto.helmet_required ?? true,
        dto.vest_required ?? true,
        dto.restricted_zone_enabled ?? true,
        dto.max_occupancy ?? null,
        dto.persistent_duration_sec ?? 0.5,
        dto.confidence_threshold ?? 0.35,
        dto.cooldown_seconds ?? 30.0,
        dto.severity ?? 'HIGH',
      ],
    );

    await fetch(`${this.infUrl}/rules/${encodeURIComponent(cameraId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rule_id: ruleId,
        helmet_required: res.rows[0].helmet_required,
        vest_required: res.rows[0].vest_required,
        restricted_zone_enabled: res.rows[0].restricted_zone_enabled,
        max_occupancy: res.rows[0].max_occupancy,
        persistent_duration_sec: res.rows[0].persistent_duration_sec,
        confidence_threshold: res.rows[0].confidence_threshold,
        cooldown_seconds: res.rows[0].cooldown_seconds,
        severity: res.rows[0].severity,
      }),
    }).catch(() => undefined);

    return res.rows[0];
  }
}
