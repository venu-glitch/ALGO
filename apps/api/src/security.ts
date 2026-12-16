import * as crypto from 'node:crypto';
import type { ConnectionOptions } from 'node:tls';

export interface StreamTicketPayload {
  userId: string;
  email: string;
  expiresAt: number;
}

const DEFAULT_TICKET_TTL_MS = 30_000;
const MAX_ACTIVE_TICKETS = 10_000;

export class StreamTicketStore {
  private readonly tickets = new Map<string, StreamTicketPayload>();

  issue(userId: string, email: string, ttlMs = DEFAULT_TICKET_TTL_MS): { ticket: string; expiresInSec: number } {
    this.pruneExpired();
    if (this.tickets.size >= MAX_ACTIVE_TICKETS) {
      const oldestKey = this.tickets.keys().next().value;
      if (oldestKey) this.tickets.delete(oldestKey);
    }
    const ticket = crypto.randomBytes(32).toString('base64url');
    this.tickets.set(ticket, {
      userId,
      email,
      expiresAt: Date.now() + ttlMs,
    });
    return { ticket, expiresInSec: Math.ceil(ttlMs / 1000) };
  }

  consume(ticket: string): { userId: string; email: string } | null {
    this.pruneExpired();
    const record = this.tickets.get(ticket);
    if (!record) return null;
    this.tickets.delete(ticket);
    if (record.expiresAt <= Date.now()) return null;
    return { userId: record.userId, email: record.email };
  }

  clear(): void {
    this.tickets.clear();
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [key, value] of this.tickets.entries()) {
      if (value.expiresAt <= now) {
        this.tickets.delete(key);
      }
    }
  }
}

export const streamTicketStore = new StreamTicketStore();

function parseCsvEnv(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

const EXTENSION_SCHEMES = [
  'chrome-extension://',
  'moz-extension://',
  'safari-web-extension://',
] as const;

export function getAllowedOrigins(env: NodeJS.ProcessEnv = process.env): {
  webOrigins: Set<string>;
  extensionOrigins: Set<string>;
} {
  const webOrigins = new Set<string>([
    ...parseCsvEnv(env.CORS_ORIGINS),
    ...parseCsvEnv(env.CORS_ORIGIN),
  ]);

  const extensionOrigins = new Set<string>();
  for (const entry of parseCsvEnv(env.ALLOWED_EXTENSION_IDS)) {
    if (EXTENSION_SCHEMES.some((scheme) => entry.startsWith(scheme))) {
      extensionOrigins.add(entry.replace(/\/+$/, ''));
    } else {
      for (const scheme of EXTENSION_SCHEMES) {
        extensionOrigins.add(`${scheme}${entry}`);
      }
    }
  }

  return { webOrigins, extensionOrigins };
}

export function isOriginAllowed(
  origin: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  const { webOrigins, extensionOrigins } = getAllowedOrigins(env);

  if (webOrigins.has(normalized)) return true;

  if (EXTENSION_SCHEMES.some((scheme) => normalized.startsWith(scheme))) {
    return extensionOrigins.has(normalized);
  }

  if (
    env.NODE_ENV !== 'production' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)
  ) {
    return true;
  }

  return false;
}

export function buildPgSslConfig(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = process.env,
): ConnectionOptions | undefined {
  let hostname = '';
  try {
    hostname = new URL(databaseUrl).hostname.toLowerCase();
  } catch {
    hostname = '';
  }

  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
    return undefined;
  }

  const isProd = env.NODE_ENV === 'production';
  const allowInsecureNonProd = !isProd && env.PG_SSL_REJECT_UNAUTHORIZED === 'false';
  const ssl: ConnectionOptions = {
    rejectUnauthorized: !allowInsecureNonProd,
  };
  if (env.PG_SSL_CA?.trim()) {
    ssl.ca = env.PG_SSL_CA.replace(/\\n/g, '\n');
  }
  return ssl;
}

export function sanitizePgConnectionString(
  databaseUrl: string,
  hasExplicitSsl: boolean,
): string {
  if (!hasExplicitSsl) return databaseUrl;
  try {
    const parsed = new URL(databaseUrl);
    // node-postgres parses ?sslmode=... and overrides the explicit `ssl` object,
    // which would silently discard `PG_SSL_CA` and custom TLS verification settings.
    parsed.searchParams.delete('sslmode');
    parsed.searchParams.delete('sslrootcert');
    return parsed.toString();
  } catch {
    return databaseUrl;
  }
}
