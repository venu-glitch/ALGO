import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Pool } from 'pg';
import { buildPgSslConfig, sanitizePgConnectionString } from './security';
import type {
  ActivationEvent,
  ActivationResponse,
  ActivePreference,
  BanditStat,
  ClassificationFeedback,
  PreferenceProfile,
  User,
} from '@algo/shared';

export interface StoredUser extends User {
  password_hash: string;
}

export interface DatabaseState {
  users: Record<string, StoredUser>;
  profiles: Record<string, PreferenceProfile>;
  activePreferences: Record<string, ActivePreference>;
  activationEvents: ActivationEvent[];
  idempotencyCache: Record<string, ActivationResponse>;
  feedback: ClassificationFeedback[];
  extensionHeartbeats: Record<string, string>;
  banditStats: Record<string, Record<string, BanditStat>>;
}

const EMPTY_STATE: DatabaseState = {
  users: {},
  profiles: {},
  activePreferences: {},
  activationEvents: [],
  idempotencyCache: {},
  feedback: [],
  extensionHeartbeats: {},
  banditStats: {},
};

@Injectable()
export class StorageService implements OnModuleInit, OnModuleDestroy {
  private state: DatabaseState = structuredClone(EMPTY_STATE);
  private readonly dataFile: string;
  private readonly isMemoryOnly: boolean;
  private pool: Pool | null = null;
  private pgReady = false;

  constructor() {
    this.isMemoryOnly = process.env.ALGO_TEST_MODE === '1';
    const dataDir = process.env.ALGO_DATA_DIR
      ? path.resolve(process.env.ALGO_DATA_DIR)
      : path.resolve(process.cwd(), 'data');
    this.dataFile = path.join(dataDir, 'algo-db.json');
  }

  async onModuleInit(): Promise<void> {
    if (this.isMemoryOnly) return;

    const isProd = process.env.NODE_ENV === 'production';
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (databaseUrl) {
      try {
        const ssl = buildPgSslConfig(databaseUrl);
        this.pool = new Pool({
          connectionString: sanitizePgConnectionString(databaseUrl, ssl !== undefined),
          ssl,
        });
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS algo_state (
            id TEXT PRIMARY KEY,
            payload JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        const res = await this.pool.query<{ payload: DatabaseState }>(
          `SELECT payload FROM algo_state WHERE id = 'primary'`,
        );
        if (res.rows[0]?.payload) {
          this.state = { ...structuredClone(EMPTY_STATE), ...res.rows[0].payload };
        }
        this.pgReady = true;
        console.log('ALGO storage connected to PostgreSQL');
        return;
      } catch (err) {
        if (isProd) {
          throw new Error(
            `PostgreSQL connection failed in production (silent fallback to local JSON is disabled): ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
        console.warn('PostgreSQL unavailable in non-production, falling back to local JSON storage:', err);
      }
    } else if (isProd && process.env.ALLOW_LOCAL_JSON_IN_PROD !== 'true') {
      throw new Error(
        'DATABASE_URL is required in production unless ALLOW_LOCAL_JSON_IN_PROD=true is explicitly set.',
      );
    }

    try {
      if (fs.existsSync(this.dataFile)) {
        const raw = fs.readFileSync(this.dataFile, 'utf-8');
        this.state = { ...structuredClone(EMPTY_STATE), ...JSON.parse(raw) };
      }
    } catch {
      this.state = structuredClone(EMPTY_STATE);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => {});
    }
  }

  get db(): DatabaseState {
    return this.state;
  }

  persist(): void {
    if (this.isMemoryOnly) return;
    if (this.pgReady && this.pool) {
      const snapshot = JSON.stringify(this.state);
      this.pool
        .query(
          `INSERT INTO algo_state (id, payload, updated_at)
           VALUES ('primary', $1::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
          [snapshot],
        )
        .catch((err) => console.error('Failed to persist state to PostgreSQL:', err));
      return;
    }
    fs.mkdirSync(path.dirname(this.dataFile), { recursive: true, mode: 0o700 });
    const tmpFile = `${this.dataFile}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.state, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    fs.chmodSync(tmpFile, 0o600);
    fs.renameSync(tmpFile, this.dataFile);
  }

  resetForTests(): void {
    this.state = structuredClone(EMPTY_STATE);
  }
}
