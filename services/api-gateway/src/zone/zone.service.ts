import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface UpsertZoneDto {
  zone_id: string;
  camera_id: string;
  name: string;
  polygon: [number, number][];
  enabled?: boolean;
  cooldown_seconds?: number;
}

@Injectable()
export class ZoneService {
  private readonly infUrl = (process.env.INFERENCE_SERVICE_URL || 'http://localhost:8001').replace(
    /\/$/,
    '',
  );

  constructor(private readonly db: DatabaseService) {}

  async list(cameraId?: string) {
    if (cameraId) {
      const res = await this.db.query(
        `SELECT * FROM restricted_zones WHERE camera_id = $1 ORDER BY created_at DESC`,
        [cameraId],
      );
      return res.rows;
    }
    const res = await this.db.query(`SELECT * FROM restricted_zones ORDER BY created_at DESC`);
    return res.rows;
  }

  async upsert(dto: UpsertZoneDto) {
    if (!dto.zone_id || !dto.camera_id || !Array.isArray(dto.polygon) || dto.polygon.length < 3) {
      throw new BadRequestException('Zone requires zone_id, camera_id, and polygon with >= 3 points');
    }
    const res = await this.db.query(
      `INSERT INTO restricted_zones (zone_id, camera_id, name, polygon, enabled, cooldown_seconds)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6)
       ON CONFLICT (zone_id) DO UPDATE
       SET name = EXCLUDED.name,
           polygon = EXCLUDED.polygon,
           enabled = EXCLUDED.enabled,
           cooldown_seconds = EXCLUDED.cooldown_seconds,
           updated_at = NOW()
       RETURNING *`,
      [
        dto.zone_id,
        dto.camera_id,
        dto.name,
        JSON.stringify(dto.polygon),
        dto.enabled ?? true,
        dto.cooldown_seconds ?? 30.0,
      ],
    );
    await this.syncCameraZones(dto.camera_id).catch(() => undefined);
    return res.rows[0];
  }

  async remove(zoneId: string) {
    const res = await this.db.query(
      `DELETE FROM restricted_zones WHERE zone_id = $1 RETURNING camera_id`,
      [zoneId],
    );
    if (res.rowCount === 0) throw new NotFoundException(`Zone '${zoneId}' not found`);
    const cameraId = res.rows[0].camera_id;
    await this.syncCameraZones(cameraId).catch(() => undefined);
    return { deleted: zoneId };
  }

  private async syncCameraZones(cameraId: string) {
    const zones = await this.list(cameraId);
    await fetch(`${this.infUrl}/zones/${encodeURIComponent(cameraId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        zones.map((z) => ({
          zone_id: z.zone_id,
          name: z.name,
          polygon: z.polygon,
          enabled: z.enabled,
          cooldown_seconds: z.cooldown_seconds,
        })),
      ),
    });
  }
}
