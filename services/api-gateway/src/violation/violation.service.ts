import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { ViolationsGateway } from '../websocket/violations.gateway';
import { ListViolationsQueryDto, UpdateViolationStatusDto } from './violation.dto';

export interface ViolationEventPayload {
  schema_version: string;
  event_id: string;
  event_type: string;
  timestamp: string;
  source_id: string;
  job_id?: string | null;
  violation_class: string;
  confidence: number;
  bbox: { x1: number; y1: number; x2: number; y2: number };
  frame_index: number;
  track_id?: number | null;
  zone_id?: string | null;
  severity?: string;
  evidence_image_path?: string | null;
  clip_path?: string | null;
}

@Injectable()
export class ViolationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly wsGateway: ViolationsGateway,
  ) {}

  async recordViolationEvent(evt: ViolationEventPayload): Promise<{ inserted: boolean; id?: number }> {
    const result = await this.db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO video_sources (source_id, name, source_type)
         VALUES ($1, $1, 'camera')
         ON CONFLICT (source_id) DO NOTHING`,
        [evt.source_id],
      );

      if (evt.job_id) {
        await client.query(
          `INSERT INTO inference_jobs (job_id, source_id, status, violations_total)
           VALUES ($1, $2, 'COMPLETED', 1)
           ON CONFLICT (job_id) DO UPDATE
           SET violations_total = inference_jobs.violations_total + 1,
               updated_at = NOW()`,
          [evt.job_id, evt.source_id],
        );
      }

      const insertRes = await client.query(
        `INSERT INTO safety_violations (
           event_id, source_id, job_id, violation_class, confidence,
           bbox, frame_index, track_id, zone_id, severity, evidence_image_path, clip_path, status, detected_at
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, 'OPEN', $13)
         ON CONFLICT (event_id) DO NOTHING
         RETURNING *`,
        [
          evt.event_id,
          evt.source_id,
          evt.job_id || null,
          evt.violation_class,
          evt.confidence,
          JSON.stringify(evt.bbox),
          evt.frame_index ?? 0,
          evt.track_id ?? null,
          evt.zone_id ?? null,
          evt.severity || 'HIGH',
          evt.evidence_image_path || null,
          evt.clip_path || null,
          evt.timestamp,
        ],
      );

      if ((insertRes.rowCount ?? 0) === 0) {
        return { inserted: false, row: null };
      }

      const row = insertRes.rows[0];
      await client.query(
        `INSERT INTO violation_status_history (violation_id, from_status, to_status, changed_by, note)
         VALUES ($1, NULL, 'OPEN', 'system', 'Initial detection')`,
        [row.id],
      );
      return { inserted: true, row };
    });

    if (result.inserted && result.row) {
      this.wsGateway.emitViolationCreated(result.row);
      return { inserted: true, id: Number(result.row.id) };
    }
    return { inserted: false };
  }

  async listViolations(query: ListViolationsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: any[] = [];
    if (query.status) {
      params.push(query.status);
      conditions.push(`status = $${params.length}`);
    }
    if (query.violation_class) {
      params.push(query.violation_class);
      conditions.push(`violation_class = $${params.length}`);
    }
    if (query.source_id) {
      params.push(query.source_id);
      conditions.push(`source_id = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRes = await this.db.query<{ total: string }>(
      `SELECT COUNT(*) AS total FROM safety_violations ${whereClause}`,
      params,
    );
    const total = Number(countRes.rows[0]?.total || 0);

    const dataParams = [...params, limit, offset];
    const rowsRes = await this.db.query(
      `SELECT * FROM safety_violations ${whereClause}
       ORDER BY detected_at DESC, id DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams,
    );

    return {
      data: rowsRes.rows,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    };
  }

  async getViolationById(id: number) {
    const res = await this.db.query(`SELECT * FROM safety_violations WHERE id = $1`, [id]);
    if (res.rowCount === 0) {
      throw new NotFoundException(`Violation #${id} not found`);
    }
    const historyRes = await this.db.query(
      `SELECT * FROM violation_status_history WHERE violation_id = $1 ORDER BY changed_at DESC, id DESC`,
      [id],
    );
    const notesRes = await this.db.query(
      `SELECT * FROM incident_notes WHERE violation_id = $1 ORDER BY created_at DESC, id DESC`,
      [id],
    );
    return {
      ...res.rows[0],
      history: historyRes.rows,
      notes: notesRes.rows,
    };
  }

  async addNote(id: number, note: string, authorEmail: string, authorRole: string) {
    const res = await this.db.query(
      `INSERT INTO incident_notes (violation_id, author_email, author_role, note)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, authorEmail, authorRole, note],
    );
    return res.rows[0];
  }

  async updateStatus(id: number, dto: UpdateViolationStatusDto) {
    const updated = await this.db.withTransaction(async (client) => {
      const existing = await client.query(
        `SELECT * FROM safety_violations WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (existing.rowCount === 0) {
        throw new NotFoundException(`Violation #${id} not found`);
      }
      const prevStatus = existing.rows[0].status;
      const updRes = await client.query(
        `UPDATE safety_violations
         SET status = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [dto.status, id],
      );
      await client.query(
        `INSERT INTO violation_status_history (violation_id, from_status, to_status, changed_by, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, prevStatus, dto.status, dto.changed_by || 'operator', dto.note || null],
      );
      return updRes.rows[0];
    });

    this.wsGateway.emitViolationUpdated(updated);
    return updated;
  }
}
