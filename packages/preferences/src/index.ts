import type {
  ContentClassification,
  EvaluationResult,
  PreferenceProfile,
} from '@algo/shared';
import { classifyMetadataDeterministic, getParentCategorySlug } from '@algo/taxonomy';
import {
  CHILD_SAFE_TIER_META,
  detectAiGeneratedContent,
  evaluateChildSafeContent,
} from './safety.js';

export {
  DEFAULT_RANKING_MODE,
  RANKING_MODE_PRESETS,
  rankDiscoveryFeed,
} from './ranking.js';
export type { RankingModePreset, RankingOptions } from './ranking.js';
export {
  CHILD_SAFE_TIER_META,
  detectAiGeneratedContent,
  evaluateChildSafeContent,
} from './safety.js';
export type { ChildSafeTierMeta } from './safety.js';

export interface EvaluationOptions {
  excludeConfidenceThreshold?: number;
  includeConfidenceThreshold?: number;
  adapterSupported?: boolean;
}

const DEFAULT_EXCLUDE_THRESHOLD = 0.65;
const DEFAULT_INCLUDE_THRESHOLD = 0.5;

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function getLabelConfidence(
  classification: ContentClassification,
  label: string,
): number {
  if (classification.label_confidences && label in classification.label_confidences) {
    return classification.label_confidences[label];
  }
  return classification.confidence;
}

/**
 * Pure deterministic 7-rank preference evaluation engine (ALGO Master PRD v2.0 FR-03).
 *
 * Precedence order (highest first):
 * 1. Explicit Creator / Item Allow   -> allow
 * 2. Explicit Creator / Item Exclude -> filter
 * 3. Keyword Exclude                 -> filter
 * 4. Subcategory Explicit Allow      -> allow (overrides broader category exclude)
 * 5. Subcategory Explicit Exclude    -> filter (overrides broader category include)
 * 6. Broad Category Exclude          -> filter
 * 7. Language / Geo / Category / Keyword Include -> prioritise / allow
 */
export function evaluateContent(
  profile: PreferenceProfile,
  classification: ContentClassification,
  options: EvaluationOptions = {},
): EvaluationResult {
  const excludeThreshold = options.excludeConfidenceThreshold ?? DEFAULT_EXCLUDE_THRESHOLD;
  const includeThreshold = options.includeConfidenceThreshold ?? DEFAULT_INCLUDE_THRESHOLD;

  if (options.adapterSupported === false) {
    return {
      decision: 'unsupported',
      matched_rule: {
        rank: 0,
        rule_type: 'default_allow',
        matched_value: 'adapter_unsupported',
        explanation: 'Platform adapter does not support content filtering.',
      },
      score: 0,
      confidence: classification.confidence,
      missing_data: ['adapter_capability'],
      recommended_action: 'none',
    };
  }

  const missingData: string[] = [];
  if (!classification.creator) missingData.push('creator');
  if (!classification.geography) missingData.push('geography');
  if (classification.topics.length === 0 && classification.subtopics.length === 0) {
    missingData.push('topics');
  }

  const creator = classification.creator ? normalize(classification.creator) : '';
  const titleText = [
    classification.title ?? '',
    classification.creator ?? '',
    ...(classification.evidence ?? []),
  ]
    .join(' ')
    .toLowerCase();

  const includeCreators = profile.include_rules.creators.map(normalize);
  const excludeCreators = profile.exclude_rules.creators.map(normalize);
  const excludeKeywords = profile.exclude_rules.keywords.map(normalize);
  const includeKeywords = profile.include_rules.keywords.map(normalize);
  const includeSubcats = new Set(profile.include_rules.subcategories.map(normalize));
  const excludeSubcats = new Set(profile.exclude_rules.subcategories.map(normalize));
  const includeCats = new Set(profile.include_rules.categories.map(normalize));
  const excludeCats = new Set(profile.exclude_rules.categories.map(normalize));

  // Rank 1: Explicit Creator / Item Allow
  if (creator && includeCreators.some((c) => creator.includes(c))) {
    const matched = includeCreators.find((c) => creator.includes(c))!;
    return {
      decision: 'allow',
      matched_rule: {
        rank: 1,
        rule_type: 'creator_allow',
        matched_value: matched,
        explanation: `Explicitly allowed creator "${matched}" overrides all exclusions.`,
      },
      score: 100,
      confidence: 1,
      missing_data: missingData,
      recommended_action: 'highlight',
    };
  }

  // Rank 2: Explicit Creator / Item Exclude
  if (creator && excludeCreators.some((c) => creator.includes(c))) {
    const matched = excludeCreators.find((c) => creator.includes(c))!;
    return {
      decision: 'filter',
      matched_rule: {
        rank: 2,
        rule_type: 'creator_exclude',
        matched_value: matched,
        explanation: `Explicitly excluded creator "${matched}".`,
      },
      score: -100,
      confidence: 1,
      missing_data: missingData,
      recommended_action: 'hide',
    };
  }

  // Safety Guardrail A: Child-Safe Age-Tier Filter (when enabled on profile)
  if (profile.child_safe_age && profile.child_safe_age !== 'off') {
    const childCheck = evaluateChildSafeContent(
      profile.child_safe_age,
      titleText,
      [...classification.topics, ...classification.subtopics],
    );
    if (childCheck.blocked) {
      return {
        decision: 'filter',
        matched_rule: {
          rank: 3,
          rule_type: 'child_safe_filter',
          matched_value: `Family Filter (${childCheck.tierLabel}): ${childCheck.matchedSignal}`,
          explanation: `Filtered by metadata-based Family Filter (${childCheck.tierLabel}) — matched signal "${childCheck.matchedSignal}".`,
        },
        score: -95,
        confidence: 0.97,
        missing_data: missingData,
        recommended_action: 'hide',
      };
    }
  }

  // Safety Guardrail B: No AI Videos (AI-slop & synthetic-content blocker)
  if (profile.block_ai_content) {
    const aiCheck = detectAiGeneratedContent(titleText);
    if (aiCheck.isAi) {
      return {
        decision: 'filter',
        matched_rule: {
          rank: 3,
          rule_type: 'ai_content_filter',
          matched_value: `AI-Label Filter (${aiCheck.matchedSignal})`,
          explanation: `Filtered by AI-label metadata filter — matched signal "${aiCheck.matchedSignal}".`,
        },
        score: -92,
        confidence: 0.96,
        missing_data: missingData,
        recommended_action: 'hide',
      };
    }
  }

  // Rank 3: Keyword Exclude (deterministic on permitted metadata)
  const matchedExcludeKw = excludeKeywords.find((kw) => kw.length > 0 && titleText.includes(kw));
  if (matchedExcludeKw) {
    return {
      decision: 'filter',
      matched_rule: {
        rank: 3,
        rule_type: 'keyword_exclude',
        matched_value: matchedExcludeKw,
        explanation: `Blocked by excluded keyword "${matchedExcludeKw}".`,
      },
      score: -90,
      confidence: 0.98,
      missing_data: missingData,
      recommended_action: 'hide',
    };
  }

  const itemSubtopics = classification.subtopics.map(normalize);
  const itemTopics = new Set(classification.topics.map(normalize));
  for (const sub of itemSubtopics) {
    const parent = getParentCategorySlug(sub);
    if (parent) itemTopics.add(parent);
  }

  // Rank 4: Subcategory Explicit Allow (overrides parent category exclude)
  for (const sub of itemSubtopics) {
    if (includeSubcats.has(sub)) {
      const conf = getLabelConfidence(classification, sub);
      if (conf >= includeThreshold) {
        return {
          decision: 'allow',
          matched_rule: {
            rank: 4,
            rule_type: 'subcategory_allow',
            matched_value: sub,
            explanation: `Explicitly allowed subcategory "${sub}" overrides broader category exclusions.`,
          },
          score: 80,
          confidence: conf,
          missing_data: missingData,
          recommended_action: 'show',
        };
      }
    }
  }

  // Rank 5: Subcategory Explicit Exclude (overrides parent category include)
  for (const sub of itemSubtopics) {
    if (excludeSubcats.has(sub)) {
      const conf = getLabelConfidence(classification, sub);
      if (conf >= excludeThreshold) {
        return {
          decision: 'filter',
          matched_rule: {
            rank: 5,
            rule_type: 'subcategory_exclude',
            matched_value: sub,
            explanation: `Blocked by excluded subcategory "${sub}" (confidence ${conf.toFixed(2)}).`,
          },
          score: -80,
          confidence: conf,
          missing_data: missingData,
          recommended_action: 'hide',
        };
      }
      return {
        decision: 'uncertain',
        matched_rule: {
          rank: 5,
          rule_type: 'uncertain_confidence',
          matched_value: sub,
          explanation: `Subcategory "${sub}" matched an exclusion but confidence (${conf.toFixed(2)}) is below threshold (${excludeThreshold}). Leaving visible.`,
        },
        score: 0,
        confidence: conf,
        missing_data: missingData,
        recommended_action: 'dim',
      };
    }
  }

  // Rank 6: Broad Category Exclude (wins over broad category include in multi-label items)
  for (const topic of itemTopics) {
    if (excludeCats.has(topic)) {
      const conf = getLabelConfidence(classification, topic);
      if (conf >= excludeThreshold) {
        return {
          decision: 'filter',
          matched_rule: {
            rank: 6,
            rule_type: 'category_exclude',
            matched_value: topic,
            explanation: `Blocked by excluded category "${topic}" (confidence ${conf.toFixed(2)}).`,
          },
          score: -70,
          confidence: conf,
          missing_data: missingData,
          recommended_action: 'hide',
        };
      }
      return {
        decision: 'uncertain',
        matched_rule: {
          rank: 6,
          rule_type: 'uncertain_confidence',
          matched_value: topic,
          explanation: `Category "${topic}" matched an exclusion but confidence (${conf.toFixed(2)}) is below threshold (${excludeThreshold}). Leaving visible.`,
        },
        score: 0,
        confidence: conf,
        missing_data: missingData,
        recommended_action: 'dim',
      };
    }
  }

  // Rank 7: Language / Geography / Keyword / Category Include
  let boost = 0;
  const reasons: string[] = [];

  const matchedIncludeKw = includeKeywords.find((kw) => kw.length > 0 && titleText.includes(kw));
  if (matchedIncludeKw) {
    boost += 30;
    reasons.push(`keyword "${matchedIncludeKw}"`);
  }

  for (const topic of itemTopics) {
    if (includeCats.has(topic)) {
      const conf = getLabelConfidence(classification, topic);
      if (conf >= includeThreshold) {
        const weightBonus = profile.weights[topic] ? Math.round(profile.weights[topic] * 0.4) : 20;
        boost += weightBonus;
        reasons.push(`category "${topic}"`);
      }
    }
  }

  if (
    profile.languages.length > 0 &&
    classification.language &&
    profile.languages.map(normalize).includes(normalize(classification.language.value))
  ) {
    boost += 10;
    reasons.push(`language "${classification.language.value}"`);
  }

  if (
    profile.geography.length > 0 &&
    classification.geography &&
    profile.geography.map(normalize).includes(normalize(classification.geography.value))
  ) {
    boost += 15;
    reasons.push(`geography "${classification.geography.value}"`);
  }

  if (reasons.length > 0) {
    return {
      decision: 'prioritise',
      matched_rule: {
        rank: 7,
        rule_type: 'include_match',
        matched_value: reasons.join(', '),
        explanation: `Prioritised by profile preferences: ${reasons.join(', ')}.`,
      },
      score: Math.min(95, boost),
      confidence: classification.confidence,
      missing_data: missingData,
      recommended_action: boost >= 35 ? 'highlight' : 'show',
    };
  }

  return {
    decision: 'allow',
    matched_rule: {
      rank: 8,
      rule_type: 'default_allow',
      matched_value: 'no_rule_triggered',
      explanation: 'No exclusion or priority rule matched; allowed by default.',
    },
    score: 0,
    confidence: classification.confidence,
    missing_data: missingData,
    recommended_action: 'show',
  };
}

/**
 * Convenience helper for zero-latency (<50ms) browser extension evaluation
 * directly from raw page card metadata.
 */
export function evaluateCardMetadata(
  profile: PreferenceProfile,
  card: { title: string; channel?: string; tags?: string[]; language?: string; geography?: string },
  options?: EvaluationOptions,
): { classification: ContentClassification; evaluation: EvaluationResult } {
  const classification = classifyMetadataDeterministic(card);
  const evaluation = evaluateContent(profile, classification, options);
  return { classification, evaluation };
}

/**
 * Normalizes arbitrary category weights so they sum cleanly to 100.
 */
export function normalizeWeights(weights: Record<string, number>): Record<string, number> {
  const entries = Object.entries(weights).filter(([, v]) => Number.isFinite(v) && v > 0);
  if (entries.length === 0) return {};
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  const raw = entries.map(([k, v]) => ({
    key: k,
    exact: (v / total) * 100,
    floor: Math.floor((v / total) * 100),
  }));
  let remainder = 100 - raw.reduce((s, r) => s + r.floor, 0);
  raw.sort((a, b) => (b.exact - b.floor) - (a.exact - a.floor));
  for (let i = 0; i < remainder; i++) {
    raw[i % raw.length].floor += 1;
  }
  const result: Record<string, number> = {};
  for (const r of raw) {
    result[r.key] = r.floor;
  }
  return result;
}

/**
 * Allocates integer feed slots for ALGO Discovery Feed proportional to category weights.
 */
export function allocateWeightedSlots(
  weights: Record<string, number>,
  totalSlots: number,
): Record<string, number> {
  const normalized = normalizeWeights(weights);
  const entries = Object.entries(normalized);
  if (entries.length === 0 || totalSlots <= 0) return {};

  const raw = entries.map(([key, pct]) => ({
    key,
    exact: (pct / 100) * totalSlots,
    floor: Math.floor((pct / 100) * totalSlots),
  }));
  let remainder = totalSlots - raw.reduce((s, r) => s + r.floor, 0);
  raw.sort((a, b) => (b.exact - b.floor) - (a.exact - a.floor));
  for (let i = 0; i < remainder; i++) {
    raw[i % raw.length].floor += 1;
  }

  const slots: Record<string, number> = {};
  for (const r of raw) {
    if (r.floor > 0) slots[r.key] = r.floor;
  }
  return slots;
}
