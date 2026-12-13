import type {
  BanditStat,
  DiscoveryItem,
  PreferenceProfile,
  RankingBreakdown,
} from '@algo/shared';

export interface RankingOptions {
  /** Fraction of feed slots reserved for fresh exploration (0.0 to 0.5, default 0.2 = 80% Match / 20% Discover). */
  exploreRatio?: number;
  /** MMR lambda balancing relevance vs. diversity (0.5 to 0.95, default 0.72). */
  diversityLambda?: number;
  /** Max items to return. */
  limit?: number;
  /** Per-creator bandit stats keyed by lowercased channel name. */
  creatorBanditStats?: Record<string, BanditStat>;
  /** Total user interactions across all creators (used in UCB1 exploration term). */
  totalInteractions?: number;
  /** Candidate IDs that came from an adjacent exploration query. */
  exploreCandidateIds?: Set<string>;
}

const CLICKBAIT_REGEX = /\b(shocking|you won't believe|gone wrong|secret exposed|100% real|click here)\b/i;

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u0d7f\u3040-\u30ff\uac00-\ud7af\s]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3),
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function computeFreshnessScore(item: DiscoveryItem): { score: number; reason?: string } {
  let score = 12;
  let reason: string | undefined;

  const publishedMs = Date.parse(item.published_at);
  if (!Number.isNaN(publishedMs)) {
    const ageDays = Math.max(0, (Date.now() - publishedMs) / (1000 * 60 * 60 * 24));
    if (ageDays <= 14) {
      score = 20;
      reason = 'Fresh release';
    } else if (ageDays <= 90) {
      score = 16;
    } else if (ageDays <= 365) {
      score = 13;
    } else {
      score = 9;
    }
  }

  // Light quality penalty for obvious clickbait or excessive ALL CAPS titles
  const letters = item.title.replace(/[^a-zA-Z]/g, '');
  const upperRatio =
    letters.length > 10
      ? letters.replace(/[^A-Z]/g, '').length / letters.length
      : 0;
  if (CLICKBAIT_REGEX.test(item.title) || upperRatio > 0.72) {
    score = Math.max(2, score - 6);
  }

  return { score, reason };
}

function computeCandidateBase(
  item: DiscoveryItem,
  profile: PreferenceProfile,
  opts: {
    exploreRatio: number;
    creatorStats: Record<string, BanditStat>;
    totalInteractions: number;
    exploreCandidateIds: Set<string>;
  },
): {
  intentScore: number;
  affinityScore: number;
  freshnessScore: number;
  explorationBonus: number;
  baseTotal: number;
  isExploreCandidate: boolean;
  reasons: string[];
  tokens: Set<string>;
} {
  const reasons: string[] = [];
  const lowerChannel = item.channel.trim().toLowerCase();
  const lowerTitle = item.title.toLowerCase();

  // 1. Intent Score (0 - 45 pts): Genre + Language + Place + Keyword match
  let intentScore = 15; // baseline for surviving 7-rank deterministic filter
  const targetSubcats = new Set(profile.include_rules.subcategories.map((s) => s.toLowerCase()));
  const targetCats = new Set(profile.include_rules.categories.map((c) => c.toLowerCase()));
  if (targetSubcats.has(item.subcategory.toLowerCase())) {
    intentScore += 14;
    reasons.push(`Matches ${profile.name}`);
  } else if (targetCats.has(item.category.toLowerCase())) {
    intentScore += 8;
  }

  const targetLang = profile.languages[0]?.toLowerCase();
  if (targetLang && targetLang !== 'any') {
    if (
      item.language.toLowerCase() === targetLang ||
      lowerTitle.includes(targetLang)
    ) {
      intentScore += 9;
      reasons.push(`${profile.languages[0]} match`);
    }
  }

  const targetPlace = profile.geography[0]?.toLowerCase();
  if (targetPlace && targetPlace !== 'global') {
    if (
      item.geography.toLowerCase() === targetPlace ||
      lowerTitle.includes(targetPlace)
    ) {
      intentScore += 7;
      reasons.push(`${profile.geography[0]} local`);
    }
  }
  intentScore = Math.min(45, intentScore);

  // 2. Creator Affinity & Bandit Signal (0 - 35 pts)
  let affinityScore = 10; // neutral prior
  const boostedCreators = profile.include_rules.creators.map((c) => c.trim().toLowerCase());
  const isBoosted = boostedCreators.some((c) => c && lowerChannel.includes(c));
  const stat = opts.creatorStats[lowerChannel];

  if (isBoosted) {
    affinityScore = 35;
    reasons.unshift('Boosted creator (+More)');
  } else if (stat) {
    // Smoothed Beta-Binomial reward estimate: (positive + 1) / (positive + negative + 2)
    const reward = (stat.positive + 1) / (stat.positive + stat.negative + 2);
    affinityScore = Math.round(reward * 30);
    if (stat.positive > stat.negative) {
      reasons.push('Liked by your watch history');
    }
  }

  // 3. UCB1 Exploration Bonus (0 - 20 pts, scaled by exploreRatio)
  const seenCount = stat ? stat.impressions + stat.positive + stat.negative : 0;
  const ucbRaw = Math.sqrt(Math.log(opts.totalInteractions + 3) / (seenCount + 1));
  const isFromExploreQuery = opts.exploreCandidateIds.has(item.video_id);
  const explorationBonus = Math.min(
    20,
    Math.round(ucbRaw * 12 * (0.5 + opts.exploreRatio * 2) + (isFromExploreQuery ? 6 : 0)),
  );

  // 4. Freshness & Quality (0 - 20 pts)
  const fresh = computeFreshnessScore(item);
  if (fresh.reason) reasons.push(fresh.reason);

  const baseTotal = Math.min(100, intentScore + affinityScore + fresh.score);
  const isExploreCandidate =
    !isBoosted && (isFromExploreQuery || seenCount === 0);

  return {
    intentScore,
    affinityScore,
    freshnessScore: fresh.score,
    explorationBonus,
    baseTotal,
    isExploreCandidate,
    reasons,
    tokens: tokenize(`${item.title} ${item.channel}`),
  };
}

/**
 * Hybrid Ranking + MMR Diversity + Explore/Exploit Bandit Reranker.
 *
 * - Exploit slots (~1 - exploreRatio): highest hybrid relevance with MMR diversity penalty
 *   so no single channel or near-duplicate title repeats back-to-back.
 * - Explore slots (~exploreRatio): highest UCB1 exploration + intent items from unseen or
 *   adjacent creators so the feed stays fresh and discovers hidden gems.
 */
export function rankDiscoveryFeed(
  items: DiscoveryItem[],
  profile: PreferenceProfile,
  options: RankingOptions = {},
): DiscoveryItem[] {
  if (items.length === 0) return [];

  const exploreRatio = Math.max(0, Math.min(0.5, options.exploreRatio ?? 0.2));
  const lambda = Math.max(0.5, Math.min(0.95, options.diversityLambda ?? 0.72));
  const limit = Math.min(items.length, options.limit ?? items.length);
  const creatorStats = options.creatorBanditStats ?? {};
  const totalInteractions = options.totalInteractions ?? 1;
  const exploreCandidateIds = options.exploreCandidateIds ?? new Set<string>();

  const scored = items.map((item) => ({
    item,
    meta: computeCandidateBase(item, profile, {
      exploreRatio,
      creatorStats,
      totalInteractions,
      exploreCandidateIds,
    }),
  }));

  const remaining = [...scored];
  const selected: Array<{
    item: DiscoveryItem;
    tokens: Set<string>;
    channel: string;
    breakdown: RankingBreakdown;
  }> = [];

  const exploreSlotsTarget = Math.round(limit * exploreRatio);
  // Interleave explore slots naturally (e.g., every 4th or 5th card)
  const explorePositions = new Set<number>();
  if (exploreSlotsTarget > 0) {
    const step = Math.max(2, Math.floor(limit / exploreSlotsTarget));
    for (let pos = step - 1; pos < limit && explorePositions.size < exploreSlotsTarget; pos += step) {
      explorePositions.add(pos);
    }
  }

  for (let slot = 0; slot < limit && remaining.length > 0; slot += 1) {
    const wantsExplore = explorePositions.has(slot);
    let bestIdx = 0;
    let bestMmr = -Infinity;
    let bestPenalty = 0;

    for (let i = 0; i < remaining.length; i += 1) {
      const cand = remaining[i];
      const candChannel = cand.item.channel.trim().toLowerCase();

      // MMR similarity against already selected items
      let maxSim = 0;
      let channelRepeats = 0;
      for (const prev of selected) {
        if (prev.channel === candChannel) {
          channelRepeats += 1;
        }
        const sim = jaccardSimilarity(cand.meta.tokens, prev.tokens);
        if (sim > maxSim) maxSim = sim;
      }

      // Strong anti-repeat penalty when same channel already appeared in the feed
      const channelPenalty = channelRepeats > 0 ? Math.min(0.85, 0.45 * channelRepeats) : 0;
      const combinedSim = Math.min(1, Math.max(maxSim, channelPenalty));
      const diversityPenaltyPts = Math.round((1 - lambda) * combinedSim * 45);

      const rawUtility = wantsExplore
        ? cand.meta.intentScore * 0.7 +
          cand.meta.freshnessScore +
          cand.meta.explorationBonus * 1.8 +
          (cand.meta.isExploreCandidate ? 12 : 0)
        : cand.meta.baseTotal + cand.meta.explorationBonus * 0.2;

      const mmrScore = lambda * rawUtility - diversityPenaltyPts;

      if (mmrScore > bestMmr) {
        bestMmr = mmrScore;
        bestIdx = i;
        bestPenalty = diversityPenaltyPts;
      }
    }

    const picked = remaining.splice(bestIdx, 1)[0];
    const bucket: 'exploit' | 'explore' = wantsExplore ? 'explore' : 'exploit';
    const reasons = [...picked.meta.reasons];
    if (bucket === 'explore') {
      reasons.unshift('Fresh Discovery pick');
    } else if (reasons.length === 0) {
      reasons.push('Top hybrid match');
    }

    const finalScore = Math.max(
      40,
      Math.min(
        99,
        Math.round(
          picked.meta.baseTotal +
            (bucket === 'explore' ? picked.meta.explorationBonus * 0.5 : 0) -
            bestPenalty * 0.5,
        ),
      ),
    );

    const breakdown: RankingBreakdown = {
      final_score: finalScore,
      intent_score: picked.meta.intentScore,
      affinity_score: picked.meta.affinityScore,
      freshness_score: picked.meta.freshnessScore,
      exploration_bonus: picked.meta.explorationBonus,
      diversity_penalty: bestPenalty,
      bucket,
      reasons: reasons.slice(0, 3),
    };

    selected.push({
      item: { ...picked.item, ranking: breakdown },
      tokens: picked.meta.tokens,
      channel: picked.item.channel.trim().toLowerCase(),
      breakdown,
    });
  }

  return selected.map((s) => s.item);
}
