import { performance } from 'node:perf_hooks';
import { evaluateCardMetadata, rankDiscoveryFeed } from '@algo/preferences';
import type { DiscoveryItem } from '@algo/shared';
import { EVAL_SCENARIOS, type EvalScenario, type LabeledCandidate } from './dataset.js';

export interface AblationMetrics {
  name: string;
  ruleCompliancePct: number;
  ndcgAt10: number;
  ildAt10: number;
  uniqueCreatorRatioPct: number;
  creatorGini: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
}

export interface LanguageClassifierMetrics {
  language: string;
  support: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface BenchmarkReport {
  totalCandidates: number;
  scenarioCount: number;
  ablations: AblationMetrics[];
  languageMetrics: LanguageClassifierMetrics[];
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u0d7f\u3040-\u30ff\uac00-\ud7af\s]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3),
  );
}

function jaccardSim(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

function computeNdcg(rankedIds: string[], relMap: Map<string, number>, k: number): number {
  const slice = rankedIds.slice(0, k);
  const dcg = slice.reduce((acc, id, idx) => {
    const rel = relMap.get(id) ?? 0;
    return acc + (Math.pow(2, rel) - 1) / Math.log2(idx + 2);
  }, 0);

  const idealRels = Array.from(relMap.values())
    .sort((a, b) => b - a)
    .slice(0, k);
  const idcg = idealRels.reduce(
    (acc, rel, idx) => acc + (Math.pow(2, rel) - 1) / Math.log2(idx + 2),
    0,
  );
  return idcg === 0 ? 0 : dcg / idcg;
}

function computeIld(items: DiscoveryItem[], k: number): number {
  const slice = items.slice(0, k);
  if (slice.length < 2) return 0;
  const tokens = slice.map((i) => tokenize(`${i.title} ${i.channel}`));
  let sumDist = 0;
  let pairs = 0;
  for (let i = 0; i < slice.length; i += 1) {
    for (let j = i + 1; j < slice.length; j += 1) {
      const sameChannel =
        slice[i].channel.trim().toLowerCase() === slice[j].channel.trim().toLowerCase();
      const sim = sameChannel ? Math.max(0.6, jaccardSim(tokens[i], tokens[j])) : jaccardSim(tokens[i], tokens[j]);
      sumDist += 1 - sim;
      pairs += 1;
    }
  }
  return pairs === 0 ? 0 : sumDist / pairs;
}

function computeCreatorGini(items: DiscoveryItem[], k: number): number {
  const slice = items.slice(0, k);
  if (slice.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const it of slice) {
    const key = it.channel.trim().toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const vals = Array.from(counts.values()).sort((a, b) => a - b);
  const n = vals.length;
  const total = vals.reduce((a, b) => a + b, 0);
  if (n <= 1 || total === 0) return 0;
  let num = 0;
  for (let i = 0; i < n; i += 1) {
    num += (2 * (i + 1) - n - 1) * vals[i];
  }
  return num / (n * total);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function filterBy7Rank(scenario: EvalScenario): DiscoveryItem[] {
  const allowed: DiscoveryItem[] = [];
  for (const cand of scenario.candidates) {
    const { evaluation } = evaluateCardMetadata(scenario.profile, {
      title: cand.item.title,
      channel: cand.item.channel,
      language: cand.item.language,
      geography: cand.item.geography,
    });
    if (evaluation.decision !== 'filter') {
      allowed.push(cand.item);
    }
  }
  return allowed;
}

function runAblation(
  name: string,
  rankFn: (scenario: EvalScenario) => DiscoveryItem[],
): AblationMetrics {
  const k = 10;
  let totalChecked = 0;
  let totalCompliant = 0;
  let ndcgSum = 0;
  let ildSum = 0;
  let uniqueRatioSum = 0;
  let giniSum = 0;
  const latencies: number[] = [];

  for (const scenario of EVAL_SCENARIOS) {
    const relMap = new Map<string, number>();
    const blockedSet = new Set<string>();
    for (const c of scenario.candidates) {
      relMap.set(c.item.video_id, c.relevance);
      if (c.shouldBeFiltered) blockedSet.add(c.item.video_id);
    }

    // Run 15 deterministic iterations per scenario to stabilize latency measurement
    let output: DiscoveryItem[] = [];
    for (let iter = 0; iter < 15; iter += 1) {
      const t0 = performance.now();
      output = rankFn(scenario);
      latencies.push(performance.now() - t0);
    }

    const topK = output.slice(0, k);
    for (const it of topK) {
      totalChecked += 1;
      if (!blockedSet.has(it.video_id)) totalCompliant += 1;
    }

    ndcgSum += computeNdcg(
      output.map((i) => i.video_id),
      relMap,
      k,
    );
    ildSum += computeIld(output, k);

    const uniqueChannels = new Set(topK.map((i) => i.channel.trim().toLowerCase())).size;
    uniqueRatioSum += topK.length > 0 ? (uniqueChannels / topK.length) * 100 : 0;
    giniSum += computeCreatorGini(output, k);
  }

  latencies.sort((a, b) => a - b);
  const n = EVAL_SCENARIOS.length;

  return {
    name,
    ruleCompliancePct: Number(((totalCompliant / Math.max(1, totalChecked)) * 100).toFixed(1)),
    ndcgAt10: Number((ndcgSum / n).toFixed(3)),
    ildAt10: Number((ildSum / n).toFixed(3)),
    uniqueCreatorRatioPct: Number((uniqueRatioSum / n).toFixed(1)),
    creatorGini: Number((giniSum / n).toFixed(3)),
    latencyP50Ms: Number(percentile(latencies, 50).toFixed(3)),
    latencyP95Ms: Number(percentile(latencies, 95).toFixed(3)),
  };
}

const ISO_TO_LANG: Record<string, string> = {
  en: 'english',
  te: 'telugu',
  hi: 'hindi',
  ta: 'tamil',
  ko: 'korean',
  es: 'spanish',
  ja: 'japanese',
  ml: 'malayalam',
  kn: 'kannada',
};

function normalizeLangLabel(raw: string): string {
  const lower = raw.trim().toLowerCase();
  return ISO_TO_LANG[lower] || lower;
}

function evaluateLanguageClassifier(): LanguageClassifierMetrics[] {
  const all: LabeledCandidate[] = EVAL_SCENARIOS.flatMap((s) => s.candidates);
  const languages = Array.from(new Set(all.map((c) => c.trueLanguage))).sort();

  return languages.map((lang) => {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let support = 0;
    for (const cand of all) {
      const pred = normalizeLangLabel(
        evaluateCardMetadata(EVAL_SCENARIOS[0].profile, {
          title: cand.item.title,
          channel: cand.item.channel,
        }).classification.language.value,
      );
      const truth = normalizeLangLabel(cand.trueLanguage);
      const target = normalizeLangLabel(lang);
      if (truth === target) support += 1;
      if (pred === target && truth === target) tp += 1;
      else if (pred === target && truth !== target) fp += 1;
      else if (pred !== target && truth === target) fn += 1;
    }
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    return {
      language: lang,
      support,
      precision: Number(precision.toFixed(3)),
      recall: Number(recall.toFixed(3)),
      f1: Number(f1.toFixed(3)),
    };
  });
}

export function runBenchmark(): BenchmarkReport {
  const ablations: AblationMetrics[] = [
    runAblation('A0: Raw Platform Order', (s) => s.candidates.map((c) => c.item)),
    runAblation('A1: 7-Rank Filter Only', (s) => filterBy7Rank(s)),
    runAblation('A2: 7-Rank + Hybrid (No MMR)', (s) =>
      rankDiscoveryFeed(filterBy7Rank(s), s.profile, {
        exploreRatio: 0,
        diversityLambda: 0.95,
        creatorBanditStats: s.banditStats,
        totalInteractions: 24,
      }),
    ),
    runAblation('A3: Full ALGO (7-Rank + Hybrid + MMR + UCB1)', (s) =>
      rankDiscoveryFeed(filterBy7Rank(s), s.profile, {
        exploreRatio: 0.2,
        diversityLambda: 0.72,
        creatorBanditStats: s.banditStats,
        totalInteractions: 24,
      }),
    ),
  ];

  return {
    totalCandidates: EVAL_SCENARIOS.reduce((acc, s) => acc + s.candidates.length, 0),
    scenarioCount: EVAL_SCENARIOS.length,
    ablations,
    languageMetrics: evaluateLanguageClassifier(),
  };
}

export function formatBenchmarkMarkdown(report: BenchmarkReport): string {
  const lines: string[] = [
    `# ALGO Offline Benchmark Report (${report.scenarioCount} multilingual scenarios, ${report.totalCandidates} labeled candidates)`,
    '',
    '## 1. Ranking & Filtering Ablation Study (k = 10)',
    '',
    '| Variant | Rule Compliance | NDCG@10 | ILD@10 (Diversity) | Unique Creators@10 | Creator Gini (↓ fairer) | Latency p50 / p95 (ms) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const a of report.ablations) {
    lines.push(
      `| ${a.name} | ${a.ruleCompliancePct}% | ${a.ndcgAt10.toFixed(3)} | ${a.ildAt10.toFixed(3)} | ${a.uniqueCreatorRatioPct}% | ${a.creatorGini.toFixed(3)} | ${a.latencyP50Ms.toFixed(2)} / ${a.latencyP95Ms.toFixed(2)} |`,
    );
  }
  lines.push(
    '',
    '## 2. Deterministic Language Classifier (Title + Channel Only, No Metadata Hint)',
    '',
    '| Language | Support | Precision | Recall | F1 |',
    '| --- | ---: | ---: | ---: | ---: |',
  );
  for (const l of report.languageMetrics) {
    lines.push(
      `| ${l.language} | ${l.support} | ${l.precision.toFixed(3)} | ${l.recall.toFixed(3)} | ${l.f1.toFixed(3)} |`,
    );
  }
  return lines.join('\n');
}
