import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface CreateCameraDto {
  camera_id: string;
  name: string;
  industrial_zone?: string;
  source_type: 'webcam_ws' | 'rtsp' | 'usb' | 'simulated_video';
  source_uri?: string;
  target_fps?: number;
  enabled?: boolean;
}

const VALID_TYPES = new Set(['webcam_ws', 'rtsp', 'usb', 'simulated_video']);

function redactUri(uri?: string | null): string | null {
  if (!uri) return null;
  return uri.replace(/(rtsp|rtsps|http|https):\/\/[^/@\s]+@/gi, '$1://***:***@');
}

@Injectable()
export class CameraService {
  private readonly infUrl = (process.env.INFERENCE_SERVICE_URL || 'http://localhost:8001').replace(
    /\/$/,
    '',
  );

  constructor(private readonly db: DatabaseService) {}

  async list() {
    const res = await this.db.query(`SELECT * FROM cameras ORDER BY created_at DESC`);
    return res.rows;
  }

  async create(dto: CreateCameraDto) {
    if (!dto.camera_id || !dto.name || !VALID_TYPES.has(dto.source_type)) {
      throw new BadRequestException('Invalid camera_id, name, or source_type');
    }
    if (dto.source_type === 'rtsp') {
      if (!dto.source_uri || !/^rtsps?:\/\//i.test(dto.source_uri)) {
        throw new BadRequestException('RTSP camera requires rtsp:// or rtsps:// source_uri');
      }
      if (dto.source_uri.includes('169.254.169.254')) {
        throw new BadRequestException('Blocked unsafe RTSP host');
      }
    }

    const safeConfig = { source_uri: redactUri(dto.source_uri) };
    const res = await this.db.query(
      `INSERT INTO cameras (camera_id, name, industrial_zone, source_type, source_config, target_fps, enabled)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
       ON CONFLICT (camera_id) DO UPDATE
       SET name = EXCLUDED.name,
           industrial_zone = EXCLUDED.industrial_zone,
           source_type = EXCLUDED.source_type,
           source_config = EXCLUDED.source_config,
           target_fps = EXCLUDED.target_fps,
           enabled = EXCLUDED.enabled,
           updated_at = NOW()
       RETURNING *`,
      [
        dto.camera_id,
        dto.name,
        dto.industrial_zone || 'General Site',
        dto.source_type,
        JSON.stringify(safeConfig),
        dto.target_fps ?? 4.0,
        dto.enabled ?? true,
      ],
    );

    // Best-effort register in FastAPI StreamManager
    await this.syncStreamToInference(dto).catch(() => undefined);
    return res.rows[0];
  }

  async remove(cameraId: string) {
    await fetch(`${this.infUrl}/streams/${encodeURIComponent(cameraId)}`, {
      method: 'DELETE',
    }).catch(() => undefined);
    const res = await this.db.query(`DELETE FROM cameras WHERE camera_id = $1 RETURNING camera_id`, [
      cameraId,
    ]);
    if (res.rowCount === 0) throw new NotFoundException(`Camera '${cameraId}' not found`);
    return { deleted: cameraId };
  }

  async control(cameraId: string, action: 'start' | 'stop' | 'restart') {
    const camRes = await this.db.query(`SELECT * FROM cameras WHERE camera_id = $1`, [cameraId]);
    if (camRes.rowCount === 0) throw new NotFoundException(`Camera '${cameraId}' not found`);
    const cam = camRes.rows[0];

    await this.syncStreamToInference({
      camera_id: cam.camera_id,
      name: cam.name,
      source_type: cam.source_type,
      source_uri: cam.source_config?.source_uri || undefined,
      target_fps: cam.target_fps,
    }).catch(() => undefined);

    const resp = await fetch(
      `${this.infUrl}/streams/${encodeURIComponent(cameraId)}/${action}`,
      { method: 'POST' },
    );
    const stats = resp.ok ? await resp.json() : { status: action === 'stop' ? 'STOPPED' : 'ERROR' };

    const upd = await this.db.query(
      `UPDATE cameras SET connection_status = $1, last_heartbeat = NOW(), updated_at = NOW()
       WHERE camera_id = $2 RETURNING *`,
      [stats.status || 'UNKNOWN', cameraId],
    );
    return upd.rows[0];
  }

  private async syncStreamToInference(dto: CreateCameraDto) {
    await fetch(`${this.infUrl}/streams`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        camera_id: dto.camera_id,
        name: dto.name,
        source_type: dto.source_type,
        source_uri: dto.source_uri || null,
        target_fps: dto.target_fps ?? 4.0,
      }),
    });
  }
}
