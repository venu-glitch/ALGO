import { describe, it, expect, beforeEach } from 'vitest';
import { StorageService } from './storage.service';
import { AlgoService } from './algo.service';

describe('AlgoService core API flows', () => {
  let storage: StorageService;
  let algo: AlgoService;

  beforeEach(() => {
    process.env.ALGO_TEST_MODE = '1';
    storage = new StorageService();
    algo = new AlgoService(storage);
  });

  it('registers user, seeds starter profiles, and enforces idempotent monotonic activation', async () => {
    const reg = await algo.register({
      email: 'venu@example.com',
      password: 'Password123!',
      display_name: 'Venu',
    });
    const profiles = algo.listProfiles(reg.user.user_id);
    expect(profiles.length).toBeGreaterThanOrEqual(3);

    const learning = profiles.find((p) => p.name.includes('Learning'))!;
    const t0 = performance.now();
    const first = algo.activatePreference(reg.user.user_id, {
      profile_id: learning.profile_id,
      source: 'web',
      idempotency_key: 'idem-001',
    });
    const elapsed = performance.now() - t0;

    expect(first.preference_version).toBe(2);
    expect(elapsed).toBeLessThan(500);

    // Duplicate idempotency_key must NOT bump preference_version
    const dup = algo.activatePreference(reg.user.user_id, {
      profile_id: learning.profile_id,
      source: 'web',
      idempotency_key: 'idem-001',
    });
    expect(dup.preference_version).toBe(2);
  });

  it('restores previous profile after temporary expiry, unless superseded by newer activation', async () => {
    const reg = await algo.register({
      email: 'temp@example.com',
      password: 'Password123!',
      display_name: 'Temp User',
    });
    const profiles = algo.listProfiles(reg.user.user_id);
    const initial = algo.getActivePreference(reg.user.user_id).active_profile;
    const comedy = profiles.find((p) => p.name.includes('Comedy'))!;
    const learning = profiles.find((p) => p.name.includes('Learning'))!;

    // Activate temporary Comedy mode for 30 minutes
    const temp = algo.activatePreference(reg.user.user_id, {
      profile_id: comedy.profile_id,
      duration_minutes: 30,
      source: 'voice',
      idempotency_key: 'idem-temp-1',
    });
    expect(temp.active_state.previous_profile_id).toBe(initial.profile_id);
    expect(temp.active_state.expires_at).not.toBeNull();

    // Simulate expiry 31 minutes later -> restores initial profile
    const futureMs = Date.now() + 31 * 60_000;
    const restoredCount = algo.sweepExpiredTemporaryProfiles(futureMs);
    expect(restoredCount).toBe(1);
    const afterRestore = algo.getActivePreference(reg.user.user_id);
    expect(afterRestore.active_profile.profile_id).toBe(initial.profile_id);
    expect(afterRestore.active_state.source).toBe('system_restore');

    // Now test superseding: start temp mode, then explicitly switch to Learning
    algo.activatePreference(reg.user.user_id, {
      profile_id: comedy.profile_id,
      duration_minutes: 15,
      source: 'web',
      idempotency_key: 'idem-temp-2',
    });
    algo.activatePreference(reg.user.user_id, {
      profile_id: learning.profile_id,
      duration_minutes: null,
      source: 'extension',
      idempotency_key: 'idem-supersede-1',
    });
    // Sweeping after 20 minutes must NOT overwrite Learning
    expect(algo.sweepExpiredTemporaryProfiles(Date.now() + 20 * 60_000)).toBe(0);
    expect(algo.getActivePreference(reg.user.user_id).active_profile.profile_id).toBe(
      learning.profile_id,
    );
  });

  it('returns weighted ALGO Discovery feed and filters out excluded political news & gossip', async () => {
    const demo = await algo.demoLogin();
    const feed = await algo.getDiscoveryFeed(demo.user.user_id, 10);
    expect(feed.items.length).toBeGreaterThan(0);
    expect(feed.filtered_out_count).toBeGreaterThanOrEqual(2);
    expect(feed.items.some((i) => i.subcategory === 'political_news')).toBe(false);
    expect(feed.items.some((i) => i.subcategory === 'celebrity')).toBe(false);
    // Political satire IS allowed by Evening Mix Rank 4 override
    expect(feed.items.some((i) => i.subcategory === 'political_satire')).toBe(true);
  });

  it('supports account export and full deletion', async () => {
    const reg = await algo.register({
      email: 'delete@example.com',
      password: 'Password123!',
      display_name: 'Delete Me',
    });
    const exported = algo.exportAccount(reg.user.user_id);
    expect(exported.profiles.length).toBeGreaterThanOrEqual(3);
    const del = algo.deleteAccount(reg.user.user_id);
    expect(del.deleted).toBe(true);
  });
});
