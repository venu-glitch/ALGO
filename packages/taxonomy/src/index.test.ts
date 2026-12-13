import { describe, it, expect } from 'vitest';
import {
  PRIMARY_CATEGORIES,
  SUBCATEGORIES,
  classifyMetadataDeterministic,
  getParentCategorySlug,
} from './index.js';

describe('@algo/taxonomy', () => {
  it('defines all 13 primary categories and subcategories', () => {
    expect(PRIMARY_CATEGORIES.length).toBe(13);
    expect(SUBCATEGORIES.length).toBeGreaterThanOrEqual(10);
    expect(getParentCategorySlug('political_satire')).toBe('politics');
  });

  it('classifies political satire separately from political news deterministically', () => {
    const satire = classifyMetadataDeterministic({
      title: 'Late Night Monologue: Political Satire on Budget Day',
      channel: 'Comedy Desk',
    });
    expect(satire.subtopics).toContain('political_satire');
    expect(satire.topics).toContain('politics');
    expect(satire.tone).toContain('humorous');
    expect(satire.confidence).toBeGreaterThanOrEqual(0.75);
  });
});
