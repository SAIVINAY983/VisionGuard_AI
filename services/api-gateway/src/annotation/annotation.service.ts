import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';

export const PPE_CLASSES_12 = [
  'helmet',
  'gloves',
  'vest',
  'boots',
  'goggles',
  'Person',
  'no_helmet',
  'no_goggle',
  'no_gloves',
  'no_boots',
  'forklift',
  'no_vest',
];

@Injectable()
export class AnnotationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly authService: AuthService,
  ) {}

  async list(status?: string) {
    if (status) {
      const res = await this.db.query(
        `SELECT * FROM annotation_reviews WHERE review_status = $1 ORDER BY created_at DESC LIMIT 100`,
        [status],
      );
      return res.rows;
    }
    const res = await this.db.query(
      `SELECT * FROM annotation_reviews ORDER BY created_at DESC LIMIT 100`,
    );
    return res.rows;
  }

  async create(dto: {
    source_id: string;
    image_path: string;
    model_predictions: any[];
    notes?: string;
  }) {
    const res = await this.db.query(
      `INSERT INTO annotation_reviews (source_id, image_path, model_predictions, reviewed_boxes, notes)
       VALUES ($1, $2, $3::jsonb, $3::jsonb, $4)
       RETURNING *`,
      [
        dto.source_id,
        dto.image_path,
        JSON.stringify(dto.model_predictions || []),
        dto.notes || null,
      ],
    );
    return res.rows[0];
  }

  async review(
    id: number,
    dto: {
      reviewed_boxes: Array<{
        class_id: number;
        x_center: number;
        y_center: number;
        width: number;
        height: number;
      }>;
      review_status: 'APPROVED' | 'REJECTED';
      notes?: string;
    },
    actor: { id: number; email: string; role: string },
  ) {
    const res = await this.db.query(
      `UPDATE annotation_reviews
       SET reviewed_boxes = $1::jsonb,
           review_status = $2,
           reviewer_email = $3,
           notes = COALESCE($4, notes),
           reviewed_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [
        JSON.stringify(dto.reviewed_boxes || []),
        dto.review_status,
        actor.email,
        dto.notes || null,
        id,
      ],
    );
    if (res.rowCount === 0) throw new NotFoundException(`Annotation review #${id} not found`);

    await this.authService.recordAudit(
      actor.id,
      actor.email,
      actor.role,
      `annotation.${dto.review_status.toLowerCase()}`,
      'annotation_reviews',
      { annotation_id: id, box_count: dto.reviewed_boxes?.length || 0 },
    );
    return res.rows[0];
  }

  async exportYolo() {
    const res = await this.db.query(
      `SELECT id, source_id, image_path, reviewed_boxes, reviewer_email, reviewed_at
       FROM annotation_reviews
       WHERE review_status = 'APPROVED'
       ORDER BY id ASC`,
    );

    const files: Record<string, string> = {
      'classes.txt': PPE_CLASSES_12.join('\n') + '\n',
    };

    for (const row of res.rows) {
      const boxes = (row.reviewed_boxes || []) as Array<{
        class_id: number;
        x_center: number;
        y_center: number;
        width: number;
        height: number;
      }>;
      const lines = boxes
        .filter((b) => b.class_id >= 0 && b.class_id < 12)
        .map(
          (b) =>
            `${b.class_id} ${b.x_center.toFixed(6)} ${b.y_center.toFixed(6)} ${b.width.toFixed(6)} ${b.height.toFixed(6)}`,
        );
      files[`review_${row.id}.txt`] = lines.join('\n') + (lines.length ? '\n' : '');
    }

    return {
      approved_count: res.rows.length,
      classes: PPE_CLASSES_12,
      files,
    };
  }
}
