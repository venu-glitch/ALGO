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

    const drama = profiles.find((p) => p.name.includes('Drama'))!;
    const t0 = performance.now();
    const first = algo.activatePreference(reg.user.user_id, {
      profile_id: drama.profile_id,
      source: 'web',
      idempotency_key: 'idem-001',
    });
    const elapsed = performance.now() - t0;

    expect(first.preference_version).toBe(2);
    expect(elapsed).toBeLessThan(500);

    // Duplicate idempotency_key must NOT bump preference_version
    const dup = algo.activatePreference(reg.user.user_id, {
      profile_id: drama.profile_id,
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
    const romcoms = profiles.find((p) => p.name.includes('Rom-Coms'))!;
    const sitcoms = profiles.find((p) => p.name.includes('Sitcoms'))!;

    // Activate temporary Rom-Coms mode for 30 minutes
    const temp = algo.activatePreference(reg.user.user_id, {
      profile_id: romcoms.profile_id,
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

    // Now test superseding: start temp mode, then explicitly switch to Sitcoms
    algo.activatePreference(reg.user.user_id, {
      profile_id: romcoms.profile_id,
      duration_minutes: 15,
      source: 'web',
      idempotency_key: 'idem-temp-2',
    });
    algo.activatePreference(reg.user.user_id, {
      profile_id: sitcoms.profile_id,
      duration_minutes: null,
      source: 'extension',
      idempotency_key: 'idem-supersede-1',
    });
    // Sweeping after 20 minutes must NOT overwrite Sitcoms
    expect(algo.sweepExpiredTemporaryProfiles(Date.now() + 20 * 60_000)).toBe(0);
    expect(algo.getActivePreference(reg.user.user_id).active_profile.profile_id).toBe(
      sitcoms.profile_id,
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

  it('learns creator preferences from 1-click feedback and classifies multilingual titles', async () => {
    const demo = await algo.demoLogin();
    const beforeVersion = algo.getActivePreference(demo.user.user_id).active_state.version;

    // 1-click "Never show" blocks creator & bumps preference_version
    const hideRes = algo.submitFeedback(demo.user.user_id, {
      content_key: 'vid_spam_1',
      title: 'Clickbait Gossip Show',
      creator: 'Gossip Daily',
      reported_labels: ['celebrity'],
      action: 'hide_similar',
    });
    expect(hideRes.profile_updated).toBe(true);
    const afterHide = algo.getActivePreference(demo.user.user_id);
    expect(afterHide.active_state.version).toBe(beforeVersion + 1);
    expect(afterHide.active_profile.exclude_rules.creators).toContain('Gossip Daily');

    // Multilingual classification detects Telugu + Hyderabad + comedy
    const classified = await algo.classifyContent(demo.user.user_id, {
      title: 'Jabardasth Telugu Comedy Skit Hyderabad Special',
      channel: 'ETV Comedy',
      evaluate_against_active: true,
    });
    expect(classified.classification.language.value).toBe('Telugu');
    expect(classified.classification.subtopics).toContain('comedy');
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

  it('clears learned creator rules and supports full algorithm factory reset', async () => {
    const demo = await algo.demoLogin();
    algo.submitFeedback(demo.user.user_id, {
      content_key: 'vid_learn_1',
      title: 'Great Comedy Clip',
      creator: 'Favorite Comic',
      reported_labels: ['comedy'],
      action: 'allow_similar',
    });
    expect(
      algo.getActivePreference(demo.user.user_id).active_profile.include_rules.creators,
    ).toContain('Favorite Comic');

    const cleared = algo.clearLearnedRules(demo.user.user_id, { scope: 'active' });
    expect(cleared.cleared_creators).toBeGreaterThanOrEqual(1);
    expect(cleared.active_profile.include_rules.creators).toEqual([]);

    algo.createProfile(demo.user.user_id, {
      name: 'Temporary Test Mode',
      description: 'Will be wiped by factory reset',
      include_rules: { categories: ['entertainment'], subcategories: ['comedy'], keywords: [], creators: [] },
      exclude_rules: { categories: [], subcategories: [], keywords: [], creators: [] },
      weights: { comedy: 100 },
      languages: ['Telugu'],
      geography: ['Hyderabad'],
    });
    expect(algo.listProfiles(demo.user.user_id).length).toBe(5);

    const beforeResetVersion = algo.getActivePreference(demo.user.user_id).active_state.version;
    const factory = algo.factoryResetAlgorithm(demo.user.user_id);
    expect(factory.reset).toBe(true);
    expect(factory.profiles.length).toBe(4);
    expect(factory.active_state.version).toBe(beforeResetVersion + 1);
  });
});
