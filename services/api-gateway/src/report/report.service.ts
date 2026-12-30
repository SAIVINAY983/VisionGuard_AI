import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class ReportService {
  constructor(private readonly db: DatabaseService) {}

  async listShifts() {
    const res = await this.db.query(`SELECT * FROM work_shifts ORDER BY start_hour ASC`);
    return res.rows;
  }

  async upsertShift(dto: {
    shift_id: string;
    name: string;
    start_hour: number;
    end_hour: number;
    is_active?: boolean;
  }) {
    const res = await this.db.query(
      `INSERT INTO work_shifts (shift_id, name, start_hour, end_hour, is_active)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (shift_id) DO UPDATE
       SET name = EXCLUDED.name, start_hour = EXCLUDED.start_hour,
           end_hour = EXCLUDED.end_hour, is_active = EXCLUDED.is_active
       RETURNING *`,
      [dto.shift_id, dto.name, dto.start_hour, dto.end_hour, dto.is_active ?? true],
    );
    return res.rows[0];
  }

  async getSafetyReport() {
    const [shifts, byClass, byCamera, byStatus, ackResTimes, violations] = await Promise.all([
      this.listShifts(),
      this.db.query<{ violation_class: string; count: string }>(
        `SELECT violation_class, COUNT(*) AS count FROM safety_violations GROUP BY violation_class ORDER BY count DESC`,
      ),
      this.db.query<{ source_id: string; count: string }>(
        `SELECT source_id, COUNT(*) AS count FROM safety_violations GROUP BY source_id ORDER BY count DESC`,
      ),
      this.db.query<{ status: string; count: string }>(
        `SELECT status, COUNT(*) AS count FROM safety_violations GROUP BY status`,
      ),
      this.db.query<{ avg_ack_sec: string | null; avg_res_sec: string | null }>(
        `SELECT
           AVG(EXTRACT(EPOCH FROM (h_ack.changed_at - v.detected_at))) AS avg_ack_sec,
           AVG(EXTRACT(EPOCH FROM (h_res.changed_at - v.detected_at))) AS avg_res_sec
         FROM safety_violations v
         LEFT JOIN LATERAL (
           SELECT changed_at FROM violation_status_history
           WHERE violation_id = v.id AND to_status = 'ACKNOWLEDGED'
           ORDER BY changed_at ASC LIMIT 1
         ) h_ack ON TRUE
         LEFT JOIN LATERAL (
           SELECT changed_at FROM violation_status_history
           WHERE violation_id = v.id AND to_status = 'RESOLVED'
           ORDER BY changed_at ASC LIMIT 1
         ) h_res ON TRUE`,
      ),
      this.db.query<{ detected_at: string }>(
        `SELECT detected_at FROM safety_violations`,
      ),
    ]);

    // Bucket violations into shifts
    const shiftCounts = shifts.map((s) => {
      let count = 0;
      for (const row of violations.rows) {
        const hr = new Date(row.detected_at).getUTCHours();
        const inShift =
          s.start_hour <= s.end_hour
            ? hr >= s.start_hour && hr < s.end_hour
            : hr >= s.start_hour || hr < s.end_hour;
        if (inShift) count += 1;
      }
      return {
        shift_id: s.shift_id,
        name: s.name,
        start_hour: s.start_hour,
        end_hour: s.end_hour,
        incident_count: count,
      };
    });

    return {
      generated_at: new Date().toISOString(),
      total_incidents: violations.rows.length,
      avg_acknowledgment_seconds: ackResTimes.rows[0]?.avg_ack_sec
        ? Number(Number(ackResTimes.rows[0].avg_ack_sec).toFixed(2))
        : null,
      avg_resolution_seconds: ackResTimes.rows[0]?.avg_res_sec
        ? Number(Number(ackResTimes.rows[0].avg_res_sec).toFixed(2))
        : null,
      shift_summary: shiftCounts,
      by_class: byClass.rows.map((r) => ({ violation_class: r.violation_class, count: Number(r.count) })),
      by_camera: byCamera.rows.map((r) => ({ source_id: r.source_id, count: Number(r.count) })),
      by_status: byStatus.rows.map((r) => ({ status: r.status, count: Number(r.count) })),
    };
  }

  async exportCsv(): Promise<string> {
    const res = await this.db.query(
      `SELECT id, event_id, source_id, violation_class, confidence, status, severity, track_id, zone_id, detected_at
       FROM safety_violations ORDER BY detected_at DESC`,
    );
    const header = 'id,event_id,source_id,violation_class,confidence,status,severity,track_id,zone_id,detected_at';
    const rows = res.rows.map((r) =>
      [
        r.id,
        r.event_id,
        r.source_id,
        r.violation_class,
        r.confidence,
        r.status,
        r.severity,
        r.track_id ?? '',
        r.zone_id ?? '',
        new Date(r.detected_at).toISOString(),
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }

  async exportPdfBuffer(): Promise<Buffer> {
    const rep = await this.getSafetyReport();
    const lines = [
      'VisionGuard AI - Industrial Safety Summary Report',
      `Generated: ${rep.generated_at}`,
      `Total Incidents: ${rep.total_incidents}`,
      `Avg Ack Time (s): ${rep.avg_acknowledgment_seconds ?? 'N/A'}`,
      `Avg Resolution Time (s): ${rep.avg_resolution_seconds ?? 'N/A'}`,
      '--- Shift Summary ---',
      ...rep.shift_summary.map(
        (s) => `${s.name} (${s.start_hour}:00-${s.end_hour}:00 UTC): ${s.incident_count} incidents`,
      ),
      '--- By Violation Class ---',
      ...rep.by_class.map((c) => `${c.violation_class}: ${c.count}`),
      '--- By Camera ---',
      ...rep.by_camera.map((c) => `${c.source_id}: ${c.count}`),
    ];

    // Minimal valid single-page PDF 1.4 with Helvetica text stream
    const escaped = lines.map((l) => l.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'));
    const textOps = escaped
      .map((l, idx) => `BT /F1 11 Tf 40 ${760 - idx * 18} Td (${l}) Tj ET`)
      .join('\n');

    const objs: string[] = [
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
      `4 0 obj << /Length ${Buffer.byteLength(textOps, 'utf-8')} >> stream\n${textOps}\nendstream endobj`,
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    ];

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (const obj of objs) {
      offsets.push(Buffer.byteLength(pdf, 'utf-8'));
      pdf += obj + '\n';
    }
    const xrefPos = Buffer.byteLength(pdf, 'utf-8');
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    return Buffer.from(pdf, 'utf-8');
  }
}
