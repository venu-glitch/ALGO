import 'reflect-metadata';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ExecutionContext, ForbiddenException, HttpException, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard, SseStreamGuard, signAccessToken } from './auth.guard';
import { RateLimit, RateLimitGuard, SlidingWindowRateLimiter, globalRateLimiter } from './rate-limit.guard';
import {
  StreamTicketStore,
  buildPgSslConfig,
  isOriginAllowed,
  sanitizePgConnectionString,
  streamTicketStore,
} from './security';
import { StorageService } from './storage.service';
import { AlgoService } from './algo.service';
import { AiClassifierService } from './ai-classifier.service';

function makeHttpContext(req: Record<string, unknown>, handler?: Function): ExecutionContext {
  const headers: Record<string, string> = {};
  const res = {
    setHeader: (k: string, v: string) => {
      headers[k] = v;
    },
    headers,
  };
  return {
    getHandler: () => handler ?? (() => {}),
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;
}

describe('Stage 2 API security hardening', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origTestMode = process.env.ALGO_TEST_MODE;
  const origDbUrl = process.env.DATABASE_URL;
  const origAllowLocal = process.env.ALLOW_LOCAL_JSON_IN_PROD;

  beforeEach(() => {
    process.env.ALGO_TEST_MODE = '1';
    streamTicketStore.clear();
    globalRateLimiter.reset();
  });

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
    process.env.ALGO_TEST_MODE = origTestMode;
    if (origDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = origDbUrl;
    if (origAllowLocal === undefined) delete process.env.ALLOW_LOCAL_JSON_IN_PROD;
    else process.env.ALLOW_LOCAL_JSON_IN_PROD = origAllowLocal;
  });

  it('disables demo login in production and never uses a static demo password', async () => {
    const storage = new StorageService();
    const algo = new AlgoService(storage);

    process.env.NODE_ENV = 'production';
    await expect(algo.demoLogin()).rejects.toThrow(ForbiddenException);

    process.env.NODE_ENV = 'development';
    const demo = await algo.demoLogin();
    expect(demo.user.email).toBe('demo@algo.app');

    // Historical hard-coded password must never work
    await expect(
      algo.login({ email: 'demo@algo.app', password: 'AlgoDemo2026!' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects JWT access tokens in URL query strings on JwtAuthGuard', () => {
    const guard = new JwtAuthGuard();
    const token = signAccessToken('usr_1', 'user@example.com');

    // Query string token must be rejected
    expect(() =>
      guard.canActivate(makeHttpContext({ headers: {}, query: { token } })),
    ).toThrow(UnauthorizedException);

    // Authorization Bearer header must succeed
    const req: Record<string, unknown> = {
      headers: { authorization: `Bearer ${token}` },
      query: {},
    };
    expect(guard.canActivate(makeHttpContext(req))).toBe(true);
    expect(req.userId).toBe('usr_1');
  });

  it('authenticates SSE streams with single-use short-lived tickets and rejects JWT query tokens', () => {
    const guard = new SseStreamGuard();
    const jwtToken = signAccessToken('usr_2', 'sse@example.com');

    // Passing a JWT in ?token= or ?ticket= must be rejected
    expect(() =>
      guard.canActivate(makeHttpContext({ headers: {}, query: { token: jwtToken } })),
    ).toThrow(UnauthorizedException);
    expect(() =>
      guard.canActivate(makeHttpContext({ headers: {}, query: { ticket: jwtToken } })),
    ).toThrow(UnauthorizedException);

    // Valid one-time ticket works once and fails on replay
    const { ticket } = streamTicketStore.issue('usr_2', 'sse@example.com', 30_000);
    const req: Record<string, unknown> = { headers: {}, query: { ticket } };
    expect(guard.canActivate(makeHttpContext(req))).toBe(true);
    expect(req.userId).toBe('usr_2');
    expect(() =>
      guard.canActivate(makeHttpContext({ headers: {}, query: { ticket } })),
    ).toThrow(UnauthorizedException);

    // Expired ticket is rejected
    const store = new StreamTicketStore();
    const expired = store.issue('usr_2', 'sse@example.com', -1);
    expect(store.consume(expired.ticket)).toBeNull();
  });

  it('rejects unknown extension origins and enforces explicit CORS allowlist', () => {
    const prodEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://app.algodetox.example',
      ALLOWED_EXTENSION_IDS: 'abcdefghijklmnopabcdefghijklmnop',
    };

    expect(isOriginAllowed('https://app.algodetox.example', prodEnv)).toBe(true);
    expect(isOriginAllowed('chrome-extension://abcdefghijklmnopabcdefghijklmnop', prodEnv)).toBe(true);
    expect(isOriginAllowed('chrome-extension://evilunknownextensionid12345678', prodEnv)).toBe(false);
    expect(isOriginAllowed('moz-extension://evil-addon-uuid', prodEnv)).toBe(false);
    expect(isOriginAllowed('safari-web-extension://evil-safari-uuid', prodEnv)).toBe(false);
    expect(isOriginAllowed('http://localhost:5173', prodEnv)).toBe(false);
    expect(isOriginAllowed('https://attacker.example', prodEnv)).toBe(false);

    // Legacy CORS_ORIGIN fallback still works
    expect(
      isOriginAllowed('https://single.example', {
        NODE_ENV: 'production',
        CORS_ORIGIN: 'https://single.example',
      }),
    ).toBe(true);
  });

  it('enforces sliding-window rate limits and returns 429 Too Many Requests', () => {
    const limiter = new SlidingWindowRateLimiter();
    expect(limiter.check('k', 2, 1000, 100).allowed).toBe(true);
    expect(limiter.check('k', 2, 1000, 200).allowed).toBe(true);
    const blocked = limiter.check('k', 2, 1000, 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
    // Window slides past first timestamp
    expect(limiter.check('k', 2, 1000, 1150).allowed).toBe(true);

    class DummyController {
      @RateLimit({ keyPrefix: 'test_login', limit: 2, windowMs: 60_000 })
      login() {}
    }
    const guard = new RateLimitGuard();
    const ctx = () =>
      makeHttpContext(
        { ip: '198.51.100.10', headers: {} },
        DummyController.prototype.login,
      );
    expect(guard.canActivate(ctx())).toBe(true);
    expect(guard.canActivate(ctx())).toBe(true);
    expect(() => guard.canActivate(ctx())).toThrow(HttpException);
    try {
      guard.canActivate(ctx());
    } catch (err) {
      expect((err as HttpException).getStatus()).toBe(429);
    }
  });

  it('enforces PostgreSQL TLS verification and fails closed without DATABASE_URL in production', async () => {
    expect(buildPgSslConfig('postgresql://algo:pass@localhost:5432/algo', { NODE_ENV: 'production' })).toBeUndefined();

    // Production remote DB always enforces rejectUnauthorized: true even if override env is set
    const prodSsl = buildPgSslConfig('postgresql://algo:pass@db.example.com:5432/algo', {
      NODE_ENV: 'production',
      PG_SSL_REJECT_UNAUTHORIZED: 'false',
    });
    expect(prodSsl).toEqual({ rejectUnauthorized: true });

    // Strips sslmode when explicit ssl options are supplied so PG_SSL_CA is preserved
    const sanitized = sanitizePgConnectionString(
      'postgresql://algo:pass@db.example.com:5432/algo?sslmode=require&application_name=algo',
      true,
    );
    expect(sanitized).not.toContain('sslmode=');
    expect(sanitized).toContain('application_name=algo');

    // StorageService fails closed in production if DATABASE_URL is missing
    process.env.ALGO_TEST_MODE = '0';
    process.env.NODE_ENV = 'production';
    delete process.env.DATABASE_URL;
    delete process.env.ALLOW_LOCAL_JSON_IN_PROD;
    const prodStorage = new StorageService();
    await expect(prodStorage.onModuleInit()).rejects.toThrow(/DATABASE_URL is required in production/);
  });

  it('validates and allow-lists LLM JSON output before merging', () => {
    const classifier = new AiClassifierService();
    const base = {
      topics: [],
      subtopics: [],
      language: { value: 'English', confidence: 0.6 },
      geography: { value: 'Global', confidence: 0.5 },
      confidence: 0.4,
      evidence: [],
    };

    const merged = classifier.mergeLlmJson(
      JSON.stringify({
        topics: ['entertainment', 'INJECTED_TOPIC', '<script>alert(1)</script>'],
        subtopics: ['comedy', 'evil_subtopic'],
        language: 'Telugu',
        geography: 'Hyderabad',
        confidence: 99,
      }),
      base,
    );
    expect(merged).not.toBeNull();
    expect(merged!.topics).toEqual(['entertainment']);
    expect(merged!.subtopics).toEqual(['comedy']);
    expect(merged!.confidence).toBe(1);
    expect(merged!.language.value).toBe('Telugu');

    // Malformed or non-object JSON returns null
    expect(classifier.mergeLlmJson('not json', base)).toBeNull();
    expect(classifier.mergeLlmJson('["array"]', base)).toBeNull();
  });
});
