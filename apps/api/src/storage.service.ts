import { Injectable, OnModuleInit } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  ActivationEvent,
  ActivationResponse,
  ActivePreference,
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
}

const EMPTY_STATE: DatabaseState = {
  users: {},
  profiles: {},
  activePreferences: {},
  activationEvents: [],
  idempotencyCache: {},
  feedback: [],
  extensionHeartbeats: {},
};

@Injectable()
export class StorageService implements OnModuleInit {
  private state: DatabaseState = structuredClone(EMPTY_STATE);
  private readonly dataFile: string;
  private readonly isMemoryOnly: boolean;

  constructor() {
    this.isMemoryOnly = process.env.ALGO_TEST_MODE === '1';
    const dataDir = process.env.ALGO_DATA_DIR
      ? path.resolve(process.env.ALGO_DATA_DIR)
      : path.resolve(process.cwd(), 'data');
    this.dataFile = path.join(dataDir, 'algo-db.json');
  }

  onModuleInit(): void {
    if (this.isMemoryOnly) return;
    try {
      if (fs.existsSync(this.dataFile)) {
        const raw = fs.readFileSync(this.dataFile, 'utf-8');
        this.state = { ...structuredClone(EMPTY_STATE), ...JSON.parse(raw) };
      }
    } catch {
      this.state = structuredClone(EMPTY_STATE);
    }
  }

  get db(): DatabaseState {
    return this.state;
  }

  persist(): void {
    if (this.isMemoryOnly) return;
    fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
    fs.writeFileSync(this.dataFile, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  resetForTests(): void {
    this.state = structuredClone(EMPTY_STATE);
  }
}
