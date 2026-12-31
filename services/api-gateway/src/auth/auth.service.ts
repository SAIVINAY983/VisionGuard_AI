import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { hashPassword, signJwt, UserRole, verifyPassword } from './auth.utils';

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly jwtSecret = (process.env.JWT_SECRET || 'visionguard-local-dev-secret').trim();
  private readonly loginAttempts = new Map<string, number[]>();

  constructor(private readonly db: DatabaseService) {}

  async onModuleInit(): Promise<void> {
    await this.seedDemoUsers();
  }

  getSecret(): string {
    return this.jwtSecret;
  }

  private async seedDemoUsers(): Promise<void> {
    await this.db.ensureMigrated();
    if ((process.env.SEED_DEMO_USERS || 'true').toLowerCase() !== 'true') {
      return;
    }
    const seeds: Array<{ email?: string; password?: string; name: string; role: UserRole }> = [
      {
        email: process.env.DEMO_ADMIN_EMAIL || 'admin@visionguard.local',
        password: process.env.DEMO_ADMIN_PASSWORD || 'Admin@VisionGuard1',
        name: 'System Admin',
        role: 'ADMIN',
      },
      {
        email: process.env.DEMO_OFFICER_EMAIL || 'officer@visionguard.local',
        password: process.env.DEMO_OFFICER_PASSWORD || 'Officer@VisionGuard1',
        name: 'Safety Officer',
        role: 'SAFETY_OFFICER',
      },
      {
        email: process.env.DEMO_OPERATOR_EMAIL || 'operator@visionguard.local',
        password: process.env.DEMO_OPERATOR_PASSWORD || 'Operator@VisionGuard1',
        name: 'Control Operator',
        role: 'OPERATOR',
      },
    ];

    for (const s of seeds) {
      if (!s.email || !s.password) continue;
      const existing = await this.db.query(`SELECT id FROM users WHERE email = $1`, [s.email]);
      if ((existing.rowCount ?? 0) === 0) {
        await this.db.query(
          `INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, $4)`,
          [s.email, s.name, hashPassword(s.password), s.role],
        );
      }
    }
    this.logger.log('Demo RBAC accounts verified in PostgreSQL');
  }

  private checkRateLimit(key: string): void {
    const now = Date.now();
    const windowMs = 60_000;
    const attempts = (this.loginAttempts.get(key) || []).filter((t) => now - t < windowMs);
    if (attempts.length >= 5) {
      throw new HttpException(
        'Too many failed login attempts. Try again in 60 seconds.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.loginAttempts.set(key, attempts);
  }

  private recordFailedAttempt(key: string): void {
    const now = Date.now();
    const attempts = (this.loginAttempts.get(key) || []).filter((t) => now - t < 60_000);
    attempts.push(now);
    this.loginAttempts.set(key, attempts);
  }

  async login(email: string, password: string, ip?: string) {
    const key = `${ip || 'local'}:${email.toLowerCase()}`;
    this.checkRateLimit(key);

    const res = await this.db.query<{
      id: number;
      email: string;
      name: string;
      password_hash: string;
      role: UserRole;
      is_active: boolean;
    }>(`SELECT * FROM users WHERE email = $1`, [email.toLowerCase()]);

    const user = res.rows[0];
    if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
      this.recordFailedAttempt(key);
      throw new UnauthorizedException('Invalid email or password');
    }

    this.loginAttempts.delete(key);
    const token = signJwt(
      { sub: user.id, email: user.email, name: user.name, role: user.role },
      this.jwtSecret,
    );
    await this.recordAudit(user.id, user.email, user.role, 'auth.login', 'users', {}, ip);

    return {
      access_token: token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    };
  }

  async listUsers() {
    const res = await this.db.query(
      `SELECT id, email, name, role, is_active, created_at FROM users ORDER BY id ASC`,
    );
    return res.rows;
  }

  async createUser(
    dto: { email: string; name: string; password: string; role: UserRole },
    actor: { id: number; email: string; role: UserRole },
  ) {
    if (!dto.email || !dto.password || dto.password.length < 8) {
      throw new BadRequestException('Valid email and password (>= 8 chars) required');
    }
    const existing = await this.db.query(`SELECT id FROM users WHERE email = $1`, [
      dto.email.toLowerCase(),
    ]);
    if ((existing.rowCount ?? 0) > 0) {
      throw new ConflictException('Email already registered');
    }
    const res = await this.db.query(
      `INSERT INTO users (email, name, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, name, role, is_active, created_at`,
      [dto.email.toLowerCase(), dto.name, hashPassword(dto.password), dto.role],
    );
    await this.recordAudit(actor.id, actor.email, actor.role, 'user.created', 'users', {
      target_email: dto.email.toLowerCase(),
      target_role: dto.role,
    });
    return res.rows[0];
  }

  async recordAudit(
    userId: number | null,
    userEmail: string,
    userRole: string,
    action: string,
    resource: string,
    details: Record<string, any> = {},
    ipAddress?: string,
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO audit_logs (user_id, user_email, user_role, action, resource, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [userId, userEmail, userRole, action, resource, JSON.stringify(details), ipAddress || null],
    );
  }

  async listAuditLogs(limit = 50) {
    const res = await this.db.query(
      `SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT $1`,
      [Math.min(Math.max(1, limit), 200)],
    );
    return res.rows;
  }
}
