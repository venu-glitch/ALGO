import { describe, expect, it } from 'vitest';
import { runBenchmark } from './index.js';

describe('@algo/eval offline multilingual benchmark', () => {
  it('enforces 100% rule compliance for A1-A3 and improves NDCG@10 over raw order', () => {
    const report = runBenchmark();
    const [a0, a1, a2, a3] = report.ablations;

    expect(a0.ruleCompliancePct).toBeLessThan(100);
    expect(a1.ruleCompliancePct).toBe(100);
    expect(a2.ruleCompliancePct).toBe(100);
    expect(a3.ruleCompliancePct).toBe(100);

    expect(a3.ndcgAt10).toBeGreaterThan(a0.ndcgAt10);
    expect(a3.ndcgAt10).toBeGreaterThan(a1.ndcgAt10);
    expect(a3.latencyP95Ms).toBeLessThan(50);
  });

  it('produces per-language precision/recall/F1 metrics for all benchmark languages', () => {
    const report = runBenchmark();
    expect(report.languageMetrics.length).toBeGreaterThanOrEqual(5);
    for (const m of report.languageMetrics) {
      expect(m.support).toBeGreaterThan(0);
      expect(m.f1).toBeGreaterThanOrEqual(0);
      expect(m.f1).toBeLessThanOrEqual(1);
    }
  });
});
