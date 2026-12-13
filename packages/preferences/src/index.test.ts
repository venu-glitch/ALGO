import { describe, it, expect } from 'vitest';
import type { ContentClassification, PreferenceProfile } from '@algo/shared';
import {
  allocateWeightedSlots,
  evaluateCardMetadata,
  evaluateContent,
  normalizeWeights,
} from './index.js';

const baseProfile: PreferenceProfile = {
  profile_id: 'prof_1',
  user_id: 'user_1',
  name: 'Balanced Evening',
  include_rules: {
    categories: ['entertainment', 'education'],
    subcategories: ['political_satire', 'comedy'],
    keywords: ['quantum'],
    creators: ['Trusted Teacher'],
  },
  exclude_rules: {
    categories: ['politics'],
    subcategories: ['celebrity', 'political_news'],
    keywords: ['clickbait', 'spoiler'],
    creators: ['Spam Channel'],
  },
  weights: { comedy: 40, travel: 25, music: 20, motivation: 15 },
  languages: ['en'],
  geography: ['Canada'],
  default_duration_min: null,
  created_at: '2026-12-13T00:00:00Z',
  updated_at: '2026-12-13T00:00:00Z',
};

describe('@algo/preferences deterministic 7-rank precedence', () => {
  it('Rank 1: explicit creator allow overrides category & keyword exclusions', () => {
    const item: ContentClassification = {
      title: 'Clickbait Election Debate Breakdown',
      creator: 'Trusted Teacher',
      topics: ['politics'],
      subtopics: ['political_news'],
      format: 'long_video',
      language: { value: 'en', confidence: 0.95 },
      tone: [],
      confidence: 0.95,
    };
    const res = evaluateContent(baseProfile, item);
    expect(res.decision).toBe('allow');
    expect(res.matched_rule.rank).toBe(1);
  });

  it('Rank 2: explicit creator exclude overrides included category', () => {
    const item: ContentClassification = {
      title: 'Great Science Lecture',
      creator: 'Spam Channel',
      topics: ['education'],
      subtopics: ['science'],
      format: 'long_video',
      language: { value: 'en', confidence: 0.95 },
      tone: ['informational'],
      confidence: 0.92,
    };
    const res = evaluateContent(baseProfile, item);
    expect(res.decision).toBe('filter');
    expect(res.matched_rule.rank).toBe(2);
  });

  it('Rank 3: keyword exclude blocks even when subcategory is allowed', () => {
    const item: ContentClassification = {
      title: 'Political Satire Movie Spoiler',
      creator: 'Random Creator',
      topics: ['politics', 'entertainment'],
      subtopics: ['political_satire'],
      format: 'long_video',
      language: { value: 'en', confidence: 0.95 },
      tone: ['humorous'],
      confidence: 0.9,
    };
    const res = evaluateContent(baseProfile, item);
    expect(res.decision).toBe('filter');
    expect(res.matched_rule.rank).toBe(3);
  });

  it('Rank 4: political_satire explicit allow overrides broad politics exclude', () => {
    const item: ContentClassification = {
      title: 'Late Night Monologue on Budget Day',
      creator: 'Comedy Desk',
      topics: ['politics', 'entertainment'],
      subtopics: ['political_satire'],
      format: 'long_video',
      language: { value: 'en', confidence: 0.95 },
      tone: ['humorous'],
      confidence: 0.9,
    };
    const res = evaluateContent(baseProfile, item);
    expect(res.decision).toBe('allow');
    expect(res.matched_rule.rank).toBe(4);
  });

  it('Rank 5: celebrity subcategory exclude overrides broad entertainment include', () => {
    const item: ContentClassification = {
      title: 'Red Carpet Gossip Roundup',
      creator: 'Hollywood Wire',
      topics: ['entertainment'],
      subtopics: ['celebrity'],
      format: 'short_video',
      language: { value: 'en', confidence: 0.95 },
      tone: [],
      confidence: 0.88,
    };
    const res = evaluateContent(baseProfile, item);
    expect(res.decision).toBe('filter');
    expect(res.matched_rule.rank).toBe(5);
  });

  it('Rank 6: multi-label [politics, entertainment] filters when politics is excluded without satire allow', () => {
    const item: ContentClassification = {
      title: 'Election Night Coverage',
      creator: 'News Network',
      topics: ['politics', 'entertainment'],
      subtopics: [],
      format: 'long_video',
      language: { value: 'en', confidence: 0.95 },
      tone: [],
      confidence: 0.85,
    };
    const res = evaluateContent(baseProfile, item);
    expect(res.decision).toBe('filter');
    expect(res.matched_rule.rank).toBe(6);
  });

  it('Low-confidence exclusion returns uncertain instead of hard-hiding', () => {
    const item: ContentClassification = {
      title: 'Ambiguous Discussion',
      creator: 'Podcast',
      topics: ['politics'],
      subtopics: [],
      format: 'long_video',
      language: { value: 'en', confidence: 0.9 },
      tone: [],
      confidence: 0.45,
      label_confidences: { politics: 0.45 },
    };
    const res = evaluateContent(baseProfile, item);
    expect(res.decision).toBe('uncertain');
    expect(res.recommended_action).toBe('dim');
  });

  it('Rank 7: prioritises matching included category, keyword, language, and geography', () => {
    const item: ContentClassification = {
      title: 'Quantum Computing Explained in Toronto',
      creator: 'Physics Lab',
      topics: ['education'],
      subtopics: ['science'],
      format: 'long_video',
      language: { value: 'en', confidence: 0.98 },
      geography: { value: 'Canada', confidence: 0.85 },
      tone: ['informational'],
      confidence: 0.94,
    };
    const res = evaluateContent(baseProfile, item);
    expect(res.decision).toBe('prioritise');
    expect(res.matched_rule.rank).toBe(7);
    expect(res.score).toBeGreaterThan(50);
  });

  it('evaluates raw YouTube card metadata in well under 50ms', () => {
    const t0 = performance.now();
    const { evaluation } = evaluateCardMetadata(baseProfile, {
      title: 'Breaking Politics: Senate Hearing Live Update',
      channel: 'News24',
    });
    const elapsed = performance.now() - t0;
    expect(evaluation.decision).toBe('filter');
    expect(elapsed).toBeLessThan(50);
  });

  it('normalizes weights to 100 and allocates Discovery Feed slots proportionally', () => {
    const norm = normalizeWeights({ comedy: 4, travel: 2.5, music: 2, motivation: 1.5 });
    expect(norm).toEqual({ comedy: 40, travel: 25, music: 20, motivation: 15 });

    const slots = allocateWeightedSlots(norm, 20);
    expect(slots).toEqual({ comedy: 8, travel: 5, music: 4, motivation: 3 });
  });
});
