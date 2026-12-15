import type { CategoryDefinition } from '@algo/shared';

export const TAXONOMY_VERSION = '2026.1';

export const CATEGORIES: CategoryDefinition[] = [
  // Primary Categories
  {
    category_id: 'cat_entertainment',
    parent_id: null,
    slug: 'entertainment',
    display_name: 'Entertainment',
    aliases: ['fun', 'shows', 'pop culture'],
    keywords: ['trailer', 'movie', 'comedy', 'standup', 'sketch', 'meme', 'celebrity', 'tv show'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_politics',
    parent_id: null,
    slug: 'politics',
    display_name: 'Politics',
    aliases: ['government', 'elections', 'policy'],
    keywords: ['election', 'parliament', 'senate', 'congress', 'president', 'prime minister', 'vote', 'political', 'policy', 'debate'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_news',
    parent_id: null,
    slug: 'news',
    display_name: 'News',
    aliases: ['current affairs', 'headlines'],
    keywords: ['breaking news', 'headline', 'live update', 'report', 'bulletin', 'journalist', 'world news'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_education',
    parent_id: null,
    slug: 'education',
    display_name: 'Education',
    aliases: ['learning', 'study', 'academics'],
    keywords: ['tutorial', 'lecture', 'explained', 'course', 'science', 'history', 'math', 'coding', 'programming', 'physics', 'lesson'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_motivation',
    parent_id: null,
    slug: 'motivation',
    display_name: 'Motivation',
    aliases: ['self-improvement', 'productivity', 'mindset'],
    keywords: ['productivity', 'habits', 'discipline', 'entrepreneur', 'leadership', 'focus', 'deep work', 'mindset', 'success'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_spiritual',
    parent_id: null,
    slug: 'spiritual',
    display_name: 'Spiritual',
    aliases: ['mindfulness', 'devotional'],
    keywords: ['meditation', 'mindfulness', 'devotional', 'mantra', 'spirituality', 'calm', 'breathwork', 'bhajan', 'prayer'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_emotional',
    parent_id: null,
    slug: 'emotional',
    display_name: 'Emotional',
    aliases: ['heartwarming', 'relationships'],
    keywords: ['family', 'relationship', 'inspirational story', 'heartwarming', 'reunion', 'kindness'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_lifestyle',
    parent_id: null,
    slug: 'lifestyle',
    display_name: 'Lifestyle',
    aliases: ['daily life', 'wellness'],
    keywords: ['travel', 'vlog', 'recipe', 'cooking', 'food', 'fitness', 'workout', 'fashion', 'home tour'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_gaming',
    parent_id: null,
    slug: 'gaming',
    display_name: 'Gaming',
    aliases: ['video games', 'esports'],
    keywords: ['gameplay', 'walkthrough', 'esports', 'valorant', 'minecraft', 'fortnite', 'speedrun', 'ps5', 'xbox', 'twitch'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_creative',
    parent_id: null,
    slug: 'creative',
    display_name: 'Creative',
    aliases: ['art', 'design'],
    keywords: ['photography', 'filmmaking', 'animation', 'ui design', 'figma', 'editing', 'cinematography', 'illustration'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_sports',
    parent_id: null,
    slug: 'sports',
    display_name: 'Sports',
    aliases: ['athletics', 'matches'],
    keywords: ['cricket', 'football', 'soccer', 'nba', 'basketball', 'tennis', 'highlights', 'ipl', 'champions league', 'f1'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_music',
    parent_id: null,
    slug: 'music',
    display_name: 'Music',
    aliases: ['songs', 'audio'],
    keywords: ['official video', 'lofi', 'instrumental', 'classical', 'acoustic', 'concert', 'album', 'playlist', 'jazz', 'symphony'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'cat_business',
    parent_id: null,
    slug: 'business_finance',
    display_name: 'Business & Finance',
    aliases: ['finance', 'startups', 'careers'],
    keywords: ['startup', 'investing', 'stock market', 'personal finance', 'career', 'saas', 'economics', 'vc', 'founder'],
    taxonomy_version: TAXONOMY_VERSION,
  },

  // Key Subcategories
  {
    category_id: 'sub_comedy',
    parent_id: 'cat_entertainment',
    slug: 'comedy',
    display_name: 'Comedy',
    aliases: ['standup', 'humour', 'humor'],
    keywords: ['standup', 'stand-up', 'comedy', 'funny', 'skit', 'parody', 'improv'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_drama',
    parent_id: 'cat_entertainment',
    slug: 'drama',
    display_name: 'Drama',
    aliases: ['web series', 'serials', 'emotional drama'],
    keywords: ['drama', 'web series', 'short film', 'emotional scene', 'episode', 'movie scene'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_romcoms',
    parent_id: 'cat_entertainment',
    slug: 'romcoms',
    display_name: 'Rom-Coms',
    aliases: ['romcom', 'rom-com', 'romantic comedy'],
    keywords: ['romcom', 'rom-com', 'romantic comedy', 'love story', 'romance comedy', 'cute couple'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_sitcoms',
    parent_id: 'cat_entertainment',
    slug: 'sitcoms',
    display_name: 'Sitcoms',
    aliases: ['sitcom', 'comedy series', 'sketch show'],
    keywords: ['sitcom', 'comedy series', 'funny episode', 'office comedy', 'laugh track', 'sketch show'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_celebrity',
    parent_id: 'cat_entertainment',
    slug: 'celebrity',
    display_name: 'Celebrity & Gossip',
    aliases: ['gossip', 'paparazzi', 'celeb drama'],
    keywords: ['celebrity', 'gossip', 'drama', 'paparazzi', 'red carpet', 'scandal', 'rumor'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_political_news',
    parent_id: 'cat_politics',
    slug: 'political_news',
    display_name: 'Political News',
    aliases: ['election news', 'political debate'],
    keywords: ['election news', 'political debate', 'campaign rally', 'breaking politics', 'party clash', 'senate hearing'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_political_satire',
    parent_id: 'cat_politics',
    slug: 'political_satire',
    display_name: 'Political Satire',
    aliases: ['political comedy', 'late night satire'],
    keywords: ['political satire', 'satire', 'late night monologue', 'parody speech', 'political comedy'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_science',
    parent_id: 'cat_education',
    slug: 'science',
    display_name: 'Science',
    aliases: ['physics', 'space', 'biology'],
    keywords: ['physics', 'quantum', 'astronomy', 'space', 'biology', 'chemistry', 'veritasium', 'kurzgesagt', 'science'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_coding',
    parent_id: 'cat_education',
    slug: 'coding',
    display_name: 'Coding & Technology',
    aliases: ['programming', 'software engineering', 'ai'],
    keywords: ['typescript', 'python', 'react', 'system design', 'coding', 'programming', 'ai engineering', 'nestjs', 'algorithm'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_travel',
    parent_id: 'cat_lifestyle',
    slug: 'travel',
    display_name: 'Travel',
    aliases: ['backpacking', 'destinations'],
    keywords: ['travel', 'city guide', 'itinerary', 'backpacking', 'japan vlog', 'europe trip', 'hiking', 'solo travel'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_food',
    parent_id: 'cat_lifestyle',
    slug: 'food',
    display_name: 'Food & Cooking',
    aliases: ['recipes', 'culinary'],
    keywords: ['recipe', 'cooking', 'street food', 'chef', 'baking', 'meal prep'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_fitness',
    parent_id: 'cat_lifestyle',
    slug: 'fitness',
    display_name: 'Fitness',
    aliases: ['workout', 'gym'],
    keywords: ['workout', 'strength training', 'running', 'mobility', 'calisthenics', 'gym'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_startups',
    parent_id: 'cat_business',
    slug: 'startups',
    display_name: 'Startups',
    aliases: ['founders', 'yc'],
    keywords: ['y combinator', 'startup', 'founder', 'product market fit', 'bootstrapping', 'saas'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_personal_finance',
    parent_id: 'cat_business',
    slug: 'personal_finance',
    display_name: 'Personal Finance',
    aliases: ['investing', 'wealth'],
    keywords: ['index fund', 'investing', 'budgeting', 'retirement', 'personal finance', 'tax'],
    taxonomy_version: TAXONOMY_VERSION,
  },
  {
    category_id: 'sub_instrumental',
    parent_id: 'cat_music',
    slug: 'instrumental',
    display_name: 'Instrumental & Focus Music',
    aliases: ['lofi', 'study music', 'ambient'],
    keywords: ['lofi', 'study beats', 'ambient', 'piano', 'instrumental', 'focus music'],
    taxonomy_version: TAXONOMY_VERSION,
  },
];

export const CATEGORY_BY_SLUG = new Map<string, CategoryDefinition>(
  CATEGORIES.map((c) => [c.slug, c]),
);

export const PRIMARY_CATEGORIES = CATEGORIES.filter((c) => c.parent_id === null);
export const SUBCATEGORIES = CATEGORIES.filter((c) => c.parent_id !== null);

export function getParentCategorySlug(slug: string): string | null {
  const cat = CATEGORY_BY_SLUG.get(slug);
  if (!cat || !cat.parent_id) return null;
  const parent = CATEGORIES.find((c) => c.category_id === cat.parent_id);
  return parent ? parent.slug : null;
}

export function getSubcategoriesFor(primarySlug: string): CategoryDefinition[] {
  const primary = CATEGORY_BY_SLUG.get(primarySlug);
  if (!primary) return [];
  return SUBCATEGORIES.filter((s) => s.parent_id === primary.category_id);
}

/**
 * Deterministic script + romanized lexical language detector (< 0.1ms).
 * Used when platform metadata does not explicitly supply a language code.
 */
export function detectLanguageDeterministic(text: string): { value: string; confidence: number } {
  if (/[\u0C00-\u0C7F]/.test(text)) return { value: 'te', confidence: 0.96 };
  if (/[\u0900-\u097F]/.test(text)) return { value: 'hi', confidence: 0.96 };
  if (/[\u0B80-\u0BFF]/.test(text)) return { value: 'ta', confidence: 0.96 };
  if (/[\u0D00-\u0D7F]/.test(text)) return { value: 'ml', confidence: 0.96 };
  if (/[\u0C80-\u0CFF]/.test(text)) return { value: 'kn', confidence: 0.96 };
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return { value: 'ko', confidence: 0.96 };
  if (/[\u3040-\u30FF]/.test(text)) return { value: 'ja', confidence: 0.96 };
  if (/[\u0600-\u06FF]/.test(text)) return { value: 'ar', confidence: 0.95 };

  const lower = text.toLowerCase();
  const lexicalRules: Array<{ code: string; pattern: RegExp }> = [
    {
      code: 'te',
      pattern: /\b(telugu|tollywood|hyderabad|banjara hills|prema|pelli|mana oori|jabardasth|etv|aha studio|chai bisket)\b/,
    },
    {
      code: 'hi',
      pattern: /\b(hindi|bollywood|mumbai|dilli|desi|yaar|baap|standup india|tvf|aib|zakir khan|kapil sharma|panchayat|kota factory)\b/,
    },
    {
      code: 'ta',
      pattern: /\b(tamil|kollywood|chennai|madras|vijay tv|kalakka povathu)\b/,
    },
    {
      code: 'ko',
      pattern: /\b(korean|k-drama|kdrama|seoul|tvn|kbs|sbs|jtbc|busan|hanbok|hallyu)\b/,
    },
    {
      code: 'es',
      pattern: /\b(spanish|español|espanol|comedia|pelicula|novela|latino|madrid|mexico)\b/,
    },
    {
      code: 'ja',
      pattern: /\b(japanese|tokyo|osaka|shonen|isekai)\b/,
    },
  ];

  for (const rule of lexicalRules) {
    if (rule.pattern.test(lower)) {
      return { value: rule.code, confidence: 0.85 };
    }
  }

  return { value: 'en', confidence: 0.65 };
}

/**
 * Stage-1 deterministic metadata classifier: extracts topics, subtopics, and evidence
 * from permitted title/channel/tags without calling an LLM (< 5ms).
 */
export function classifyMetadataDeterministic(input: {
  title: string;
  channel?: string;
  tags?: string[];
  language?: string;
  geography?: string;
}) {
  const text = [input.title, input.channel ?? '', ...(input.tags ?? [])]
    .join(' ')
    .toLowerCase();

  const topics = new Set<string>();
  const subtopics = new Set<string>();
  const evidence: string[] = [];
  const labelConfidences: Record<string, number> = {};

  for (const cat of CATEGORIES) {
    let hits = 0;
    for (const kw of cat.keywords) {
      if (text.includes(kw.toLowerCase())) {
        hits += 1;
        evidence.push(`matched:${cat.slug}:${kw}`);
      }
    }
    if (hits > 0) {
      const conf = Math.min(0.96, 0.72 + hits * 0.1);
      labelConfidences[cat.slug] = conf;
      if (cat.parent_id === null) {
        topics.add(cat.slug);
      } else {
        subtopics.add(cat.slug);
        const parentSlug = getParentCategorySlug(cat.slug);
        if (parentSlug) {
          topics.add(parentSlug);
          labelConfidences[parentSlug] = Math.max(labelConfidences[parentSlug] ?? 0, conf - 0.03);
        }
      }
    }
  }

  const maxConf = Object.values(labelConfidences).length
    ? Math.max(...Object.values(labelConfidences))
    : 0.35;

  const tone: string[] = [];
  if (subtopics.has('comedy') || subtopics.has('political_satire') || text.includes('funny')) {
    tone.push('humorous');
  }
  if (topics.has('education') || text.includes('explained') || text.includes('tutorial')) {
    tone.push('informational');
  }
  if (topics.has('motivation')) {
    tone.push('inspirational');
  }

  const detectedLanguage = input.language
    ? { value: input.language, confidence: 0.95 }
    : detectLanguageDeterministic([input.title, input.channel ?? '', ...(input.tags ?? [])].join(' '));

  return {
    title: input.title,
    creator: input.channel,
    topics: Array.from(topics),
    subtopics: Array.from(subtopics),
    format: 'long_video' as const,
    language: detectedLanguage,
    geography: input.geography ? { value: input.geography, confidence: 0.85 } : undefined,
    tone,
    confidence: Number(maxConf.toFixed(2)),
    label_confidences: labelConfidences,
    evidence,
  };
}
