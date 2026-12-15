import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  exportBenchmarkArtifacts,
  loadExternalJsonlCandidates,
  runBenchmark,
} from './index.js';

describe('@algo/eval 300+ item offline multilingual benchmark', () => {
  it('evaluates 364 candidates across 7 scenarios (incl. Child-Safe + No AI), enforces 100% rule compliance, and improves NDCG & creator fairness', () => {
    const report = runBenchmark();
    expect(report.scenarioCount).toBe(7);
    expect(report.totalCandidates).toBeGreaterThanOrEqual(360);

    const [a0, a1, a2, a3] = report.ablations;
    expect(a0.ruleCompliancePct).toBeLessThan(100);
    expect(a1.ruleCompliancePct).toBe(100);
    expect(a2.ruleCompliancePct).toBe(100);
    expect(a3.ruleCompliancePct).toBe(100);

    expect(a3.ndcgAt10).toBeGreaterThan(a0.ndcgAt10);
    expect(a3.ndcgAt10).toBeGreaterThan(a1.ndcgAt10);
    // With 8-item boosted-creator clusters, MMR+UCB1 (A3) must achieve >= unique creators and <= Gini vs No-MMR (A2)
    expect(a3.uniqueCreatorRatioPct).toBeGreaterThanOrEqual(a2.uniqueCreatorRatioPct);
    expect(a3.creatorGini).toBeLessThanOrEqual(a2.creatorGini);
    expect(report.paretoSweep.length).toBe(12);
    expect(report.bootstrapTests.length).toBe(3);
  });

  it('produces per-language precision/recall/F1, macro-F1, and micro-F1 metrics', () => {
    const report = runBenchmark();
    expect(report.languageMetrics.length).toBeGreaterThanOrEqual(6);
    expect(report.macroF1).toBeGreaterThan(0.75);
    expect(report.microF1).toBeGreaterThan(0.75);
  });

  it('exports Hugging Face / Zenodo-ready JSONL artifacts and reloads candidates cleanly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'algo-eval-export-'));
    try {
      const out = exportBenchmarkArtifacts(tmpDir);
      expect(out.totalCandidates).toBeGreaterThanOrEqual(300);
      expect(fs.existsSync(out.candidatesFile)).toBe(true);
      expect(fs.existsSync(out.scenariosFile)).toBe(true);
      expect(fs.existsSync(out.reportFile)).toBe(true);

      const reloaded = loadExternalJsonlCandidates(out.candidatesFile);
      expect(reloaded.length).toBe(out.totalCandidates);
      expect(reloaded[0].item.title.length).toBeGreaterThan(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
