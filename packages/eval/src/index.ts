import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { evaluateCardMetadata, rankDiscoveryFeed } from '@algo/preferences';
import type { DiscoveryItem } from '@algo/shared';
import { EVAL_SCENARIOS, type EvalScenario, type LabeledCandidate } from './dataset.js';

export { EVAL_SCENARIOS, loadExternalJsonlCandidates } from './dataset.js';
export type { EvalScenario, LabeledCandidate } from './dataset.js';

export interface AblationMetrics {
  name: string;
  ruleCompliancePct: number;
  ndcgAt10: number;
  ildAt10: number;
  uniqueCreatorRatioPct: number;
  creatorGini: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
  perScenarioNdcg: number[];
  perScenarioGini: number[];
}

export interface BootstrapDelta {
  comparison: string;
  metric: string;
  meanDelta: number;
  ci95Low: number;
  ci95High: number;
  pValueTwoSided: number;
}

export interface ParetoPoint {
  diversityLambda: number;
  exploreRatio: number;
  ndcgAt10: number;
  ildAt10: number;
  uniqueCreatorRatioPct: number;
  creatorGini: number;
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
  bootstrapTests: BootstrapDelta[];
  paretoSweep: ParetoPoint[];
  languageMetrics: LanguageClassifierMetrics[];
  macroF1: number;
  microF1: number;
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
      const sim = sameChannel
        ? Math.max(0.6, jaccardSim(tokens[i], tokens[j]))
        : jaccardSim(tokens[i], tokens[j]);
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
  scenarios: EvalScenario[] = EVAL_SCENARIOS,
  iterations = 10,
): AblationMetrics {
  const k = 10;
  let totalChecked = 0;
  let totalCompliant = 0;
  let ndcgSum = 0;
  let ildSum = 0;
  let uniqueRatioSum = 0;
  let giniSum = 0;
  const latencies: number[] = [];
  const perScenarioNdcg: number[] = [];
  const perScenarioGini: number[] = [];

  for (const scenario of scenarios) {
    const relMap = new Map<string, number>();
    const blockedSet = new Set<string>();
    for (const c of scenario.candidates) {
      relMap.set(c.item.video_id, c.relevance);
      if (c.shouldBeFiltered) blockedSet.add(c.item.video_id);
    }

    let ranked: DiscoveryItem[] = [];
    for (let iter = 0; iter < iterations; iter += 1) {
      const t0 = performance.now();
      ranked = rankFn(scenario);
      latencies.push(performance.now() - t0);
    }

    const topK = ranked.slice(0, k);
    for (const item of topK) {
      totalChecked += 1;
      if (!blockedSet.has(item.video_id)) totalCompliant += 1;
    }

    const ndcg = computeNdcg(
      ranked.map((r) => r.video_id),
      relMap,
      k,
    );
    const gini = computeCreatorGini(ranked, k);
    perScenarioNdcg.push(ndcg);
    perScenarioGini.push(gini);

    ndcgSum += ndcg;
    ildSum += computeIld(ranked, k);
    const uniqueCreators = new Set(topK.map((i) => i.channel.trim().toLowerCase())).size;
    uniqueRatioSum += topK.length > 0 ? uniqueCreators / topK.length : 0;
    giniSum += gini;
  }

  latencies.sort((a, b) => a - b);
  const n = scenarios.length;
  return {
    name,
    ruleCompliancePct: totalChecked > 0 ? Number(((totalCompliant / totalChecked) * 100).toFixed(1)) : 100,
    ndcgAt10: Number((ndcgSum / n).toFixed(3)),
    ildAt10: Number((ildSum / n).toFixed(3)),
    uniqueCreatorRatioPct: Number(((uniqueRatioSum / n) * 100).toFixed(1)),
    creatorGini: Number((giniSum / n).toFixed(3)),
    latencyP50Ms: Number(percentile(latencies, 50).toFixed(3)),
    latencyP95Ms: Number(percentile(latencies, 95).toFixed(3)),
    perScenarioNdcg,
    perScenarioGini,
  };
}

/** Deterministic seeded PRNG (Mulberry32) for reproducible bootstrap tests. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pairedBootstrap(
  comparison: string,
  metric: string,
  treatment: number[],
  baseline: number[],
  resamples = 2000,
  seed = 20261215,
): BootstrapDelta {
  const n = treatment.length;
  const diffs = treatment.map((v, i) => v - baseline[i]);
  const observedMean = diffs.reduce((a, b) => a + b, 0) / n;
  const rand = mulberry32(seed);
  const bootMeans: number[] = [];

  for (let b = 0; b < resamples; b += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      sum += diffs[Math.floor(rand() * n)];
    }
    bootMeans.push(sum / n);
  }
  bootMeans.sort((a, b) => a - b);

  const ci95Low = bootMeans[Math.floor(0.025 * resamples)];
  const ci95High = bootMeans[Math.floor(0.975 * resamples)];
  const nonPositive = bootMeans.filter((m) => m <= 0).length;
  const nonNegative = bootMeans.filter((m) => m >= 0).length;
  const pTwoSided = Math.min(1, (2 * Math.min(nonPositive, nonNegative)) / resamples);

  return {
    comparison,
    metric,
    meanDelta: Number(observedMean.toFixed(4)),
    ci95Low: Number(ci95Low.toFixed(4)),
    ci95High: Number(ci95High.toFixed(4)),
    pValueTwoSided: Number(pTwoSided.toFixed(4)),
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

function evaluateLanguageClassifier(
  scenarios: EvalScenario[] = EVAL_SCENARIOS,
): { metrics: LanguageClassifierMetrics[]; macroF1: number; microF1: number } {
  const all: LabeledCandidate[] = scenarios.flatMap((s) => s.candidates);
  const languages = Array.from(new Set(all.map((c) => c.trueLanguage))).sort();
  let totalTp = 0;

  const metrics = languages.map((lang) => {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let support = 0;
    const target = normalizeLangLabel(lang);

    for (const cand of all) {
      const pred = normalizeLangLabel(
        evaluateCardMetadata(scenarios[0].profile, {
          title: cand.item.title,
          channel: cand.item.channel,
        }).classification.language.value,
      );
      const truth = normalizeLangLabel(cand.trueLanguage);
      if (truth === target) support += 1;
      if (pred === target && truth === target) tp += 1;
      else if (pred === target && truth !== target) fp += 1;
      else if (pred !== target && truth === target) fn += 1;
    }

    totalTp += tp;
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

  const macroF1 =
    metrics.length > 0
      ? Number((metrics.reduce((acc, m) => acc + m.f1, 0) / metrics.length).toFixed(3))
      : 0;
  const microF1 = all.length > 0 ? Number((totalTp / all.length).toFixed(3)) : 0;

  return { metrics, macroF1, microF1 };
}

export function runParetoSweep(scenarios: EvalScenario[] = EVAL_SCENARIOS): ParetoPoint[] {
  const lambdas = [0.55, 0.72, 0.85, 0.95];
  const explores = [0.0, 0.2, 0.4];
  const points: ParetoPoint[] = [];

  for (const diversityLambda of lambdas) {
    for (const exploreRatio of explores) {
      const res = runAblation(
        `λ=${diversityLambda}, ε=${exploreRatio}`,
        (s) =>
          rankDiscoveryFeed(filterBy7Rank(s), s.profile, {
            exploreRatio,
            diversityLambda,
            creatorBanditStats: s.banditStats,
            totalInteractions: 30,
          }),
        scenarios,
        1,
      );
      points.push({
        diversityLambda,
        exploreRatio,
        ndcgAt10: res.ndcgAt10,
        ildAt10: res.ildAt10,
        uniqueCreatorRatioPct: res.uniqueCreatorRatioPct,
        creatorGini: res.creatorGini,
      });
    }
  }
  return points;
}

export function runBenchmark(scenarios: EvalScenario[] = EVAL_SCENARIOS): BenchmarkReport {
  const a0 = runAblation('A0: Raw Platform Order', (s) => s.candidates.map((c) => c.item), scenarios);
  const a1 = runAblation('A1: 7-Rank Filter Only', (s) => filterBy7Rank(s), scenarios);
  const a2 = runAblation(
    'A2: 7-Rank + Hybrid (No MMR/UCB1)',
    (s) =>
      rankDiscoveryFeed(filterBy7Rank(s), s.profile, {
        exploreRatio: 0,
        diversityLambda: 0.95,
        creatorBanditStats: s.banditStats,
        totalInteractions: 30,
      }),
    scenarios,
  );
  const a3 = runAblation(
    'A3: Full ALGO (7-Rank + Hybrid + MMR + UCB1)',
    (s) =>
      rankDiscoveryFeed(filterBy7Rank(s), s.profile, {
        exploreRatio: 0.2,
        diversityLambda: 0.72,
        creatorBanditStats: s.banditStats,
        totalInteractions: 30,
      }),
    scenarios,
  );

  const bootstrapTests: BootstrapDelta[] = [
    pairedBootstrap('A3 vs A0', 'NDCG@10 (↑)', a3.perScenarioNdcg, a0.perScenarioNdcg),
    pairedBootstrap('A3 vs A1', 'NDCG@10 (↑)', a3.perScenarioNdcg, a1.perScenarioNdcg),
    pairedBootstrap('A3 vs A2', 'Creator Gini (↓)', a3.perScenarioGini, a2.perScenarioGini),
  ];

  const paretoSweep = runParetoSweep(scenarios);
  const { metrics: languageMetrics, macroF1, microF1 } = evaluateLanguageClassifier(scenarios);

  return {
    totalCandidates: scenarios.reduce((acc, s) => acc + s.candidates.length, 0),
    scenarioCount: scenarios.length,
    ablations: [a0, a1, a2, a3],
    bootstrapTests,
    paretoSweep,
    languageMetrics,
    macroF1,
    microF1,
  };
}

/** Export benchmark scenarios, labeled candidates, and summary JSON for Hugging Face / Zenodo. */
export function exportBenchmarkArtifacts(
  outDir: string,
  scenarios: EvalScenario[] = EVAL_SCENARIOS,
): { candidatesFile: string; scenariosFile: string; reportFile: string; totalCandidates: number } {
  fs.mkdirSync(outDir, { recursive: true });
  const candidatesFile = path.join(outDir, 'algo_multilingual_benchmark_v1.jsonl');
  const scenariosFile = path.join(outDir, 'algo_scenarios_v1.jsonl');
  const reportFile = path.join(outDir, 'algo_benchmark_results_v1.json');

  const candidateLines: string[] = [];
  const scenarioLines: string[] = [];

  for (const s of scenarios) {
    scenarioLines.push(
      JSON.stringify({
        scenario_id: s.id,
        name: s.name,
        languages: s.profile.languages,
        geography: s.profile.geography,
        include_rules: s.profile.include_rules,
        exclude_rules: s.profile.exclude_rules,
        bandit_stats: s.banditStats,
        candidate_count: s.candidates.length,
      }),
    );

    s.candidates.forEach((c, idx) => {
      candidateLines.push(
        JSON.stringify({
          scenario_id: s.id,
          raw_rank: idx + 1,
          video_id: c.item.video_id,
          title: c.item.title,
          channel: c.item.channel,
          category: c.item.category,
          subcategory: c.item.subcategory,
          language: c.item.language,
          geography: c.item.geography,
          published_at: c.item.published_at,
          true_language: c.trueLanguage,
          relevance: c.relevance,
          should_be_filtered: c.shouldBeFiltered,
          strata: c.strata,
        }),
      );
    });
  }

  fs.writeFileSync(candidatesFile, `${candidateLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(scenariosFile, `${scenarioLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(reportFile, `${JSON.stringify(runBenchmark(scenarios), null, 2)}\n`, 'utf8');

  return {
    candidatesFile,
    scenariosFile,
    reportFile,
    totalCandidates: candidateLines.length,
  };
}

export function formatBenchmarkMarkdown(report: BenchmarkReport): string {
  const lines: string[] = [
    `# ALGO Synthetic Invariant & Regression Benchmark Report (${report.scenarioCount} scenarios, ${report.totalCandidates} synthetic candidates)`,
    '',
    '> **Scope:** Offline synthetic regression & invariant suite — verifies deterministic rules, creator caps, and Pareto trade-offs, **not** real-world population accuracy.',
    '',
    '## 1. Ranking & Filtering Ablation Study (k = 10)',
    '',
    '| Variant | Rule Compliance | NDCG@10 | ILD@10 (Diversity) | Unique Creators@10 | Creator Gini (↓ fairer) | Latency p50 / p95 (ms) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const row of report.ablations) {
    lines.push(
      `| ${row.name} | ${row.ruleCompliancePct}% | ${row.ndcgAt10.toFixed(3)} | ${row.ildAt10.toFixed(3)} | ${row.uniqueCreatorRatioPct}% | ${row.creatorGini.toFixed(3)} | ${row.latencyP50Ms.toFixed(2)} / ${row.latencyP95Ms.toFixed(2)} |`,
    );
  }

  lines.push(
    '',
    '## 2. Paired Bootstrap Significance Tests (2,000 seeded resamples, 95% CI)',
    '',
    '| Comparison | Metric | Mean Δ | 95% CI | Two-Sided p |',
    '| --- | --- | ---: | --- | ---: |',
  );

  for (const b of report.bootstrapTests) {
    const pFormatted = b.pValueTwoSided < 0.001 ? '< 0.001' : b.pValueTwoSided.toFixed(4);
    lines.push(
      `| ${b.comparison} | ${b.metric} | ${b.meanDelta >= 0 ? '+' : ''}${b.meanDelta.toFixed(4)} | [${b.ci95Low.toFixed(4)}, ${b.ci95High.toFixed(4)}] | ${pFormatted} |`,
    );
  }

  lines.push(
    '',
    '## 3. MMR (λ) × UCB1 (ε) Pareto Sensitivity Sweep (k = 10)',
    '',
    '| λ (MMR) | ε (Explore) | NDCG@10 | ILD@10 | Unique Creators@10 | Creator Gini (↓) |',
    '| ---: | ---: | ---: | ---: | ---: | ---: |',
  );

  for (const p of report.paretoSweep) {
    lines.push(
      `| ${p.diversityLambda.toFixed(2)} | ${p.exploreRatio.toFixed(2)} | ${p.ndcgAt10.toFixed(3)} | ${p.ildAt10.toFixed(3)} | ${p.uniqueCreatorRatioPct}% | ${p.creatorGini.toFixed(3)} |`,
    );
  }

  lines.push(
    '',
    `## 4. Deterministic Language Classifier (Title + Channel Only, Macro-F1 = ${report.macroF1.toFixed(3)}, Micro-F1 = ${report.microF1.toFixed(3)})`,
    '',
    '| Language | Support | Precision | Recall | F1 | Notes |',
    '| --- | ---: | ---: | ---: | ---: | --- |',
  );

  for (const m of report.languageMetrics) {
    const note = m.support < 10 ? 'Tiny slice (n < 10; not reliable)' : '';
    lines.push(
      `| ${m.language} | ${m.support} | ${m.precision.toFixed(3)} | ${m.recall.toFixed(3)} | ${m.f1.toFixed(3)} | ${note} |`,
    );
  }

  return lines.join('\n');
}
