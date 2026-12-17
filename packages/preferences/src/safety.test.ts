import { describe, expect, it } from 'vitest';
import type { PreferenceProfile } from '@algo/shared';
import {
  detectAiGeneratedContent,
  evaluateCardMetadata,
  evaluateChildSafeContent,
} from './index.js';

function makeProfile(overrides: Partial<PreferenceProfile> = {}): PreferenceProfile {
  const now = new Date().toISOString();
  return {
    profile_id: 'test_profile',
    user_id: 'test_user',
    name: 'Test',
    include_rules: { categories: [], subcategories: [], keywords: [], creators: [] },
    exclude_rules: { categories: [], subcategories: [], keywords: [], creators: [] },
    weights: {},
    languages: ['English'],
    geography: ['Global'],
    default_duration_min: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

describe('No AI Videos (AI-slop & synthetic-content detector)', () => {
  it('blocks explicit AI-generated, synthetic, and generative-tool video signals', () => {
    const aiTitles = [
      'Crying AI Cat Saves Baby from Fire #aislop #shorts',
      'Hyper-Realistic Movie Trailer Made with AI (OpenAI Sora)',
      'Breaking Bad in 1950s | Midjourney + Runway Gen-3',
      'Taylor Swift AI Cover - Suno AI',
      'Funny Cartoon [AI Video] ElevenLabs Voiceover',
      'Altered or synthetic content disclosure clip',
    ];
    for (const title of aiTitles) {
      expect(detectAiGeneratedContent(title).isAi, title).toBe(true);
    }
  });

  it('does not false-positive on normal human videos or science/cooking titles', () => {
    const humanTitles = [
      'How to Make Hyderabadi Biryani at Home',
      'Solar System Planets Explained for Kids',
      'Standup Comedy Live in Bengaluru',
      'Watercolor Painting Tutorial for Beginners',
    ];
    for (const title of humanTitles) {
      expect(detectAiGeneratedContent(title).isAi, title).toBe(false);
    }
  });

  it('filters AI videos inside evaluateCardMetadata when block_ai_content is enabled', () => {
    const profile = makeProfile({ block_ai_content: true });
    const blocked = evaluateCardMetadata(profile, {
      title: 'Epic Dinosaur Battle #aigenerated #sora',
      channel: 'AI Shorts Daily',
    });
    expect(blocked.evaluation.decision).toBe('filter');
    expect(blocked.evaluation.matched_rule.rule_type).toBe('ai_content_filter');

    const allowed = evaluateCardMetadata(profile, {
      title: 'Real Dinosaur Fossils at Natural History Museum',
      channel: 'Nat Geo Kids',
    });
    expect(allowed.evaluation.decision).not.toBe('filter');
  });
});

describe('Child-Safe Mode (Age-Tier Content Filtering)', () => {
  it('enforces graduated age-tier rules across 4-7, 8-12, and 13-16', () => {
    // Explicit/gambling blocked across ALL child/teen tiers
    for (const tier of ['kids_4_7', 'kids_8_12', 'teen_13_16'] as const) {
      expect(evaluateChildSafeContent(tier, '18+ Casino Betting Real Money Tricks').blocked).toBe(
        true,
      );
    }

    // Horror / true crime / skibidi brainrot blocked for 4-7 and 8-12, allowed for 13-16
    expect(evaluateChildSafeContent('kids_4_7', 'Scary True Crime Murder Mystery').blocked).toBe(
      true,
    );
    expect(evaluateChildSafeContent('kids_8_12', 'Skibidi Toilet Brainrot Compilation').blocked).toBe(
      true,
    );
    expect(evaluateChildSafeContent('teen_13_16', 'Clean Coding Tutorial in Python').blocked).toBe(
      false,
    );

    // Shooting games / zombies blocked for 4-7, allowed for 8-12 & 13-16
    expect(evaluateChildSafeContent('kids_4_7', 'GTA Zombie Gunfight Highlights').blocked).toBe(
      true,
    );
    expect(
      evaluateChildSafeContent('kids_4_7', 'ABC Phonics Song and Cute Animals for Toddlers')
        .blocked,
    ).toBe(false);
  });

  it('still honors Rank 1 explicit parent-whitelisted creator allow', () => {
    const profile = makeProfile({
      child_safe_age: 'kids_4_7',
      include_rules: {
        categories: [],
        subcategories: [],
        keywords: [],
        creators: ['Trusted Family Channel'],
      },
    });
    const res = evaluateCardMetadata(profile, {
      title: 'Friendly Ghost Story for Halloween',
      channel: 'Trusted Family Channel',
    });
    expect(res.evaluation.decision).toBe('allow');
    expect(res.evaluation.matched_rule.rank).toBe(1);
  });

  it('documents metadata-only boundaries: misleading titles & unlabelled AI can pass, while educational videos containing blocked terms report the matched signal', () => {
    const familyProfile = makeProfile({ child_safe_age: 'kids_4_7', block_ai_content: true });

    // 1. Misleading title with innocent metadata passes metadata-only Family Filter
    const misleading = evaluateCardMetadata(familyProfile, {
      title: 'Cute Rainbow Song for Toddlers #kids',
      channel: 'Random Uploader',
    });
    expect(misleading.evaluation.decision).not.toBe('filter');

    // 2. Unlabelled AI video with no disclosure/tool/hashtag passes AI-label metadata filter
    const unlabelledAi = evaluateCardMetadata(familyProfile, {
      title: 'Relaxing Rain Over Kyoto Street Ambience 4K',
      channel: 'Calm Visuals',
    });
    expect(unlabelledAi.evaluation.decision).not.toBe('filter');

    // 3. Legitimate educational video discussing AI tools or blocked words is filtered with exact matched signal
    const educationalAi = evaluateCardMetadata(familyProfile, {
      title: 'How Midjourney Diffusion Models Work — University Lecture',
      channel: 'CS Lectures',
    });
    expect(educationalAi.evaluation.decision).toBe('filter');
    expect(educationalAi.evaluation.matched_rule.rule_type).toBe('ai_content_filter');
    expect(educationalAi.evaluation.matched_rule.matched_value).toContain('midjourney');
    expect(educationalAi.evaluation.matched_rule.explanation).toContain('midjourney');

    // 4. False-positive recovery: whitelisting the educational creator overrides AI-label & Family exclusions
    const recoveredProfile = makeProfile({
      child_safe_age: 'kids_4_7',
      block_ai_content: true,
      include_rules: {
        categories: [],
        subcategories: [],
        keywords: [],
        creators: ['CS Lectures'],
      },
    });
    const recovered = evaluateCardMetadata(recoveredProfile, {
      title: 'How Midjourney Diffusion Models Work — University Lecture',
      channel: 'CS Lectures',
    });
    expect(recovered.evaluation.decision).toBe('allow');
    expect(recovered.evaluation.matched_rule.rank).toBe(1);
    expect(recovered.evaluation.matched_rule.rule_type).toBe('creator_allow');
  });
});
