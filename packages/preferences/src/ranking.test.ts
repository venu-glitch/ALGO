import { describe, expect, it } from 'vitest';
import type { DiscoveryItem, PreferenceProfile } from '@algo/shared';
import { rankDiscoveryFeed } from './ranking';

const baseProfile: PreferenceProfile = {
  profile_id: 'prof_test',
  user_id: 'usr_1',
  name: 'Comedy',
  description: 'Telugu comedy in Hyderabad',
  include_rules: {
    categories: ['entertainment'],
    subcategories: ['comedy'],
    keywords: ['standup', 'comedy'],
    creators: ['Favorite Comic'],
  },
  exclude_rules: {
    categories: ['politics'],
    subcategories: ['political_news'],
    keywords: ['gossip'],
    creators: [],
  },
  weights: { comedy: 100 },
  languages: ['Telugu'],
  geography: ['Hyderabad'],
  default_duration_min: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

function makeItem(overrides: Partial<DiscoveryItem> & { video_id: string; title: string; channel: string }): DiscoveryItem {
  return {
    category: 'entertainment',
    subcategory: 'comedy',
    language: 'Telugu',
    geography: 'Hyderabad',
    duration: '10:00',
    thumbnail_url: 'https://example.com/thumb.jpg',
    embed_url: 'https://www.youtube.com/embed/abc',
    watch_url: 'https://www.youtube.com/watch?v=abc',
    published_at: new Date().toISOString(),
    source: 'youtube_live',
    evaluation: {
      decision: 'prioritise',
      matched_rule: {
        rank: 7,
        rule_type: 'include_match',
        matched_value: 'comedy',
        explanation: 'Matches Comedy',
      },
      score: 1,
      confidence: 0.9,
      missing_data: [],
      recommended_action: 'highlight',
    },
    ...overrides,
  };
}

describe('rankDiscoveryFeed (Hybrid + MMR Diversity + Explore/Exploit Bandits)', () => {
  it('ranks boosted creators and exact language/place matches first', () => {
    const items = [
      makeItem({
        video_id: 'v_generic',
        title: 'Random Clip',
        channel: 'Generic Channel',
        language: 'English',
        geography: 'Global',
      }),
      makeItem({
        video_id: 'v_boosted',
        title: 'Hyderabad Telugu Standup Special',
        channel: 'Favorite Comic',
        language: 'Telugu',
        geography: 'Hyderabad',
      }),
    ];

    const ranked = rankDiscoveryFeed(items, baseProfile, { exploreRatio: 0 });
    expect(ranked[0].video_id).toBe('v_boosted');
    expect(ranked[0].ranking?.final_score).toBeGreaterThan(ranked[1].ranking?.final_score ?? 0);
    expect(ranked[0].ranking?.reasons).toContain('Boosted creator (+More)');
  });

  it('uses MMR diversity to prevent a single channel from dominating back-to-back slots', () => {
    const items = [
      makeItem({ video_id: 'v1', title: 'Hyderabad Standup Part 1', channel: 'Same Channel' }),
      makeItem({ video_id: 'v2', title: 'Hyderabad Standup Part 2', channel: 'Same Channel' }),
      makeItem({ video_id: 'v3', title: 'Hyderabad Standup Part 3', channel: 'Same Channel' }),
      makeItem({ video_id: 'v4', title: 'Telugu Sketch Show Live', channel: 'Fresh Channel A' }),
      makeItem({ video_id: 'v5', title: 'Comedy Night Banjara Hills', channel: 'Fresh Channel B' }),
    ];

    const ranked = rankDiscoveryFeed(items, baseProfile, { exploreRatio: 0, limit: 4 });
    // Top 3 slots should all be distinct channels thanks to MMR diversity penalty
    const top3Channels = new Set(ranked.slice(0, 3).map((i) => i.channel));
    expect(top3Channels.size).toBe(3);
  });

  it('allocates explore slots using UCB1 exploration bonus and labels them cleanly', () => {
    const items = Array.from({ length: 8 }, (_, idx) =>
      makeItem({
        video_id: `v_${idx}`,
        title: `Telugu Comedy Show Episode ${idx}`,
        channel: `Creator ${idx}`,
      }),
    );

    const ranked = rankDiscoveryFeed(items, baseProfile, {
      exploreRatio: 0.25,
      limit: 8,
      exploreCandidateIds: new Set(['v_6', 'v_7']),
      creatorBanditStats: {
        'creator 0': { impressions: 20, positive: 15, negative: 1, last_interacted_at: new Date().toISOString() },
        'creator 1': { impressions: 20, positive: 14, negative: 1, last_interacted_at: new Date().toISOString() },
      },
      totalInteractions: 50,
    });

    const exploreItems = ranked.filter((i) => i.ranking?.bucket === 'explore');
    const exploitItems = ranked.filter((i) => i.ranking?.bucket === 'exploit');
    expect(exploreItems.length).toBe(2);
    expect(exploitItems.length).toBe(6);
    expect(exploreItems[0].ranking?.reasons[0]).toBe('Fresh Discovery pick');
  });

  it('caps same-creator items in the first screen by ranking mode (Balanced=2, Diverse=1, Focused=3) unless allow-listed', () => {
    const items = [
      // 6 high-scoring videos from one non-allow-listed dominant creator
      ...Array.from({ length: 6 }, (_, i) =>
        makeItem({
          video_id: `dom_${i}`,
          title: `Hyderabad Telugu Comedy Special Part ${i + 1}`,
          channel: 'Dominant Studio',
        }),
      ),
      // 10 other distinct creators so the first screen of 10 can be filled without cap fallback
      ...Array.from({ length: 10 }, (_, i) =>
        makeItem({
          video_id: `alt_${i}`,
          title: `Telugu Standup Clip ${i + 1}`,
          channel: `Indie Comic ${i + 1}`,
          geography: 'Global',
        }),
      ),
    ];

    const balanced = rankDiscoveryFeed(items, baseProfile, { rankingMode: 'balanced', limit: 10 });
    const balancedDomCount = balanced.filter((i) => i.channel === 'Dominant Studio').length;
    expect(balancedDomCount).toBeLessThanOrEqual(2);

    const diverse = rankDiscoveryFeed(items, baseProfile, { rankingMode: 'diverse', limit: 10 });
    const diverseDomCount = diverse.filter((i) => i.channel === 'Dominant Studio').length;
    expect(diverseDomCount).toBeLessThanOrEqual(1);

    const focused = rankDiscoveryFeed(items, baseProfile, { rankingMode: 'focused', limit: 10 });
    const focusedDomCount = focused.filter((i) => i.channel === 'Dominant Studio').length;
    expect(focusedDomCount).toBeLessThanOrEqual(3);

    // Explicitly boosted/allow-listed creator ('Favorite Comic') is exempt from the cap
    const boostedItems = [
      ...Array.from({ length: 4 }, (_, i) =>
        makeItem({
          video_id: `fav_${i}`,
          title: `Hyderabad Telugu Standup Show ${i + 1}`,
          channel: 'Favorite Comic',
        }),
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        makeItem({
          video_id: `other_${i}`,
          title: `Generic Video ${i + 1}`,
          channel: `Other ${i + 1}`,
          language: 'English',
          geography: 'Global',
        }),
      ),
    ];
    const withBoosted = rankDiscoveryFeed(boostedItems, baseProfile, {
      rankingMode: 'diverse',
      exploreRatio: 0,
      limit: 6,
    });
    expect(withBoosted.filter((i) => i.channel === 'Favorite Comic').length).toBeGreaterThan(1);
  });

  it('uses plain-language reasons without MMR/UCB1 jargon and ranks 500 candidates quickly', () => {
    const items = Array.from({ length: 500 }, (_, i) =>
      makeItem({
        video_id: `perf_${i}`,
        title: `Telugu Comedy Standup Video ${i}`,
        channel: `Creator ${i % 25}`,
      }),
    );

    const t0 = performance.now();
    const ranked = rankDiscoveryFeed(items, baseProfile, { rankingMode: 'balanced', limit: 20 });
    const elapsedMs = performance.now() - t0;

    expect(ranked.length).toBe(20);
    expect(elapsedMs).toBeLessThan(250);
    for (const item of ranked) {
      for (const reason of item.ranking?.reasons ?? []) {
        expect(reason).not.toMatch(/\b(MMR|UCB1|bandit|hybrid)\b/i);
      }
    }
  });
});
