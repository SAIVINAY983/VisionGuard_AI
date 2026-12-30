import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class DemoService {
  constructor(
    private readonly db: DatabaseService,
    private readonly authService: AuthService,
  ) {}

  isDemoModeEnabled(): boolean {
    return (process.env.DEMO_MODE || 'true').toLowerCase() === 'true';
  }

  async getDemoStatus() {
    const enabled = this.isDemoModeEnabled();
    const [cams, zones, rules, seededViolations] = await Promise.all([
      this.db.query(`SELECT COUNT(*)::int AS c FROM cameras WHERE camera_id LIKE 'demo-sim-%'`),
      this.db.query(`SELECT COUNT(*)::int AS c FROM restricted_zones WHERE zone_id LIKE 'demo-zone-%'`),
      this.db.query(`SELECT COUNT(*)::int AS c FROM safety_rules WHERE rule_id LIKE 'demo-rule-%'`),
      this.db.query(
        `SELECT COUNT(*)::int AS c FROM safety_violations WHERE source_id LIKE 'demo-sim-%'`,
      ),
    ]);

    return {
      demo_mode_enabled: enabled,
      notice:
        'Seeded incidents and simulated camera streams are isolated demonstration records and do not represent live industrial activity.',
      demo_accounts: enabled
        ? [
            {
              role: 'ADMIN',
              email: process.env.DEMO_ADMIN_EMAIL || 'admin@visionguard.local',
              password: process.env.DEMO_ADMIN_PASSWORD || 'Admin@VisionGuard1',
              scope: 'Full configuration, model switching, user management, demo reset',
            },
            {
              role: 'SAFETY_OFFICER',
              email: process.env.DEMO_OFFICER_EMAIL || 'officer@visionguard.local',
              password: process.env.DEMO_OFFICER_PASSWORD || 'Officer@VisionGuard1',
              scope: 'Incident resolution, annotation studio review/export, shift reports',
            },
            {
              role: 'OPERATOR',
              email: process.env.DEMO_OPERATOR_EMAIL || 'operator@visionguard.local',
              password: process.env.DEMO_OPERATOR_PASSWORD || 'Operator@VisionGuard1',
              scope: 'Live monitoring, detection studio, incident acknowledgment',
            },
          ]
        : [],
      sample_media: {
        images: [
          '/samples/sample_ppe_site.jpg',
          '/samples/sample_no_helmet.jpg',
        ],
        videos: ['data/samples/sample_site_walkthrough.mp4'],
      },
      seeded_counts: {
        simulated_cameras: cams.rows[0]?.c ?? 0,
        restricted_zones: zones.rows[0]?.c ?? 0,
        safety_rules: rules.rows[0]?.c ?? 0,
        demo_incidents: seededViolations.rows[0]?.c ?? 0,
      },
    };
  }

  async resetDemoEnvironment(
    actor: { id: number; email: string; role: string },
    ipAddress?: string,
  ) {
    if (!this.isDemoModeEnabled()) {
      throw new ForbiddenException('Demo mode is disabled in this environment');
    }

    await this.db.withTransaction(async (client) => {
      // Remove only isolated demo records
      await client.query(`DELETE FROM safety_violations WHERE source_id LIKE 'demo-sim-%'`);
      await client.query(`DELETE FROM restricted_zones WHERE zone_id LIKE 'demo-zone-%'`);
      await client.query(`DELETE FROM safety_rules WHERE rule_id LIKE 'demo-rule-%'`);
      await client.query(`DELETE FROM cameras WHERE camera_id LIKE 'demo-sim-%'`);
      await client.query(`DELETE FROM video_sources WHERE source_id LIKE 'demo-sim-%'`);
      await client.query(`DELETE FROM annotation_reviews WHERE source_id LIKE 'demo-demo-%'`);

      // Seed simulated video sources & cameras (disabled by default to protect CPU)
      await client.query(
        `INSERT INTO video_sources (source_id, name, source_type, location)
         VALUES
           ('demo-sim-gate-a', '[SIMULATED] Gate A - Crane Perimeter', 'simulated_video', 'Crane Sector A'),
           ('demo-sim-bay-b', '[SIMULATED] Loading Bay B - Forklift Zone', 'simulated_video', 'Loading Bay B')
         ON CONFLICT (source_id) DO UPDATE SET name = EXCLUDED.name`,
      );

      await client.query(
        `INSERT INTO cameras (camera_id, name, industrial_zone, source_type, source_config, target_fps, enabled, connection_status)
         VALUES
           ('demo-sim-gate-a', '[SIMULATED] Gate A - Crane Perimeter', 'Crane Sector A', 'simulated_video', '{"source_uri":"data/samples/sample_site_walkthrough.mp4","simulated":true}'::jsonb, 4.0, false, 'IDLE'),
           ('demo-sim-bay-b', '[SIMULATED] Loading Bay B - Forklift Zone', 'Loading Bay B', 'simulated_video', '{"source_uri":"data/samples/sample_site_walkthrough.mp4","simulated":true}'::jsonb, 4.0, false, 'IDLE')`,
      );

      // Seed preconfigured restricted zones
      await client.query(
        `INSERT INTO restricted_zones (zone_id, camera_id, name, polygon, enabled, cooldown_seconds)
         VALUES
           ('demo-zone-crane-1', 'demo-sim-gate-a', 'Crane Swing Exclusion Zone', '[[0.15,0.25],[0.62,0.25],[0.62,0.85],[0.15,0.85]]'::jsonb, true, 30.0),
           ('demo-zone-bay-1', 'demo-sim-bay-b', 'Forklift Loading Apron', '[[0.40,0.35],[0.90,0.35],[0.90,0.92],[0.40,0.92]]'::jsonb, true, 30.0)`,
      );

      // Seed sample safety rules
      await client.query(
        `INSERT INTO safety_rules (rule_id, camera_id, industrial_zone, helmet_required, vest_required, restricted_zone_enabled, max_occupancy, persistent_duration_sec, confidence_threshold, cooldown_seconds, severity)
         VALUES
           ('demo-rule-gate-a', 'demo-sim-gate-a', 'Crane Sector A', true, true, true, 6, 0.5, 0.25, 30.0, 'HIGH'),
           ('demo-rule-bay-b', 'demo-sim-bay-b', 'Loading Bay B', true, true, true, 4, 0.5, 0.25, 30.0, 'CRITICAL')`,
      );

      // Seed clearly labelled demonstration incidents
      const demoViolations = [
        {
          eventId: '11111111-1111-4111-8111-000000000001',
          sourceId: 'demo-sim-gate-a',
          cls: 'no_helmet',
          conf: 0.88,
          bbox: { x1: 210, y1: 110, x2: 295, y2: 340 },
          status: 'OPEN',
          severity: 'HIGH',
          trackId: 101,
          zoneId: null,
        },
        {
          eventId: '11111111-1111-4111-8111-000000000002',
          sourceId: 'demo-sim-bay-b',
          cls: 'no_vest',
          conf: 0.84,
          bbox: { x1: 380, y1: 150, x2: 470, y2: 410 },
          status: 'ACKNOWLEDGED',
          severity: 'MEDIUM',
          trackId: 102,
          zoneId: null,
        },
        {
          eventId: '11111111-1111-4111-8111-000000000003',
          sourceId: 'demo-sim-gate-a',
          cls: 'restricted_zone_entry',
          conf: 0.91,
          bbox: { x1: 160, y1: 200, x2: 255, y2: 430 },
          status: 'RESOLVED',
          severity: 'CRITICAL',
          trackId: 103,
          zoneId: 'demo-zone-crane-1',
        },
      ];

      for (const v of demoViolations) {
        await client.query(
          `INSERT INTO safety_violations
             (event_id, source_id, violation_class, confidence, bbox, frame_index, status, severity, track_id, zone_id, detected_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, 12, $6, $7, $8, $9, NOW() - INTERVAL '15 minutes')`,
          [v.eventId, v.sourceId, v.cls, v.conf, JSON.stringify(v.bbox), v.status, v.severity, v.trackId, v.zoneId],
        );
      }

      // Seed annotation review example
      await client.query(
        `INSERT INTO annotation_reviews (source_id, image_path, model_predictions, reviewed_boxes, review_status, notes)
         VALUES (
           'demo-demo-sample-1',
           '/samples/sample_no_helmet.jpg',
           '[{"class_id":6,"class_name":"no_helmet","confidence":0.86,"bbox":{"x1":180,"y1":75,"x2":235,"y2":135}}]'::jsonb,
           '[]'::jsonb,
           'PENDING',
           '[DEMO_SEEDED] Example pending human-in-the-loop review for no_helmet verification'
         )`,
      );
    });

    await this.authService.recordAudit(
      actor.id,
      actor.email,
      actor.role,
      'demo.reset',
      'demo_environment',
      { seeded: true },
      ipAddress,
    );

    return this.getDemoStatus();
  }
}
