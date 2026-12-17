import type { ActivePreference, PreferenceProfile } from '@algo/shared';

export const LANGUAGE_OPTIONS = [
  'Any',
  'English',
  'Telugu',
  'Hindi',
  'Tamil',
  'Malayalam',
  'Kannada',
  'Korean',
  'Spanish',
  'Japanese',
];

export const PLACE_OPTIONS = [
  'Global',
  'India',
  'Hyderabad',
  'Mumbai',
  'Chennai',
  'Bengaluru',
  'USA',
  'UK',
  'Canada',
  'South Korea',
  'Japan',
];

export const NETFLIX_GENRE_PRESETS = [
  'Comedy',
  'Drama',
  'Rom-Coms',
  'Sitcoms',
  'Thrillers',
  'Sci-Fi',
  'Documentaries',
  'Stand-up',
  'Movies',
  'Music',
  'Travel',
  'Tech',
  'Sports',
  'Learning',
  'Kids Learning',
  'Cartoons',
  'Science for Kids',
];

export const AVOID_TOPIC_PRESETS = [
  'Politics',
  'Breaking News',
  'Clickbait',
  'Gossip',
  'Violence',
  'Celebrity',
  'Misinformation',
  'Rage Bait',
  'AI Slop',
];

export interface TemporaryTimerState {
  active: boolean;
  paused: boolean;
  modeName: string;
  profileId: string;
  previousProfileId: string;
  durationMin: number;
  remainingMs: number;
  endsAt: number | null;
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  type: 'profile_switch' | 'rule_update' | 'temp_mode' | 'sync' | 'feedback';
  summary: string;
}

export function buildStandaloneStarterProfiles(): PreferenceProfile[] {
  const now = new Date().toISOString();
  return [
    {
      profile_id: 'standalone_comedy',
      user_id: 'standalone',
      name: 'Comedy',
      description: 'Pure stand-up comedy, sketches, and satire — tailored by your language & region.',
      is_template: true,
      include_rules: {
        categories: ['entertainment'],
        subcategories: ['comedy', 'standup'],
        keywords: ['standup', 'comedy', 'sketch'],
        creators: [],
      },
      exclude_rules: {
        categories: ['politics', 'news'],
        subcategories: ['political_news', 'celebrity'],
        keywords: ['clickbait', 'breaking politics'],
        creators: [],
      },
      weights: { comedy: 100 },
      languages: ['English'],
      geography: ['India'],
      default_duration_min: null,
      created_at: now,
      updated_at: now,
    },
    {
      profile_id: 'standalone_drama',
      user_id: 'standalone',
      name: 'Drama',
      description: 'Gripping drama, short films, and web series — filtered by language & region.',
      is_template: true,
      include_rules: {
        categories: ['entertainment', 'emotional'],
        subcategories: ['drama', 'movies'],
        keywords: ['drama', 'short film', 'web series'],
        creators: [],
      },
      exclude_rules: {
        categories: ['politics', 'news'],
        subcategories: ['political_news', 'celebrity'],
        keywords: ['clickbait', 'gossip'],
        creators: [],
      },
      weights: { drama: 100 },
      languages: ['English'],
      geography: ['India'],
      default_duration_min: null,
      created_at: now,
      updated_at: now,
    },
    {
      profile_id: 'standalone_romcoms',
      user_id: 'standalone',
      name: 'Rom-Coms',
      description: 'Feel-good romantic comedies and light-hearted love stories by language & region.',
      is_template: true,
      include_rules: {
        categories: ['entertainment'],
        subcategories: ['romcoms', 'comedy'],
        keywords: ['romcom', 'romantic comedy', 'love story'],
        creators: [],
      },
      exclude_rules: {
        categories: ['politics', 'news'],
        subcategories: ['political_news', 'celebrity'],
        keywords: ['clickbait', 'gossip'],
        creators: [],
      },
      weights: { romcoms: 100 },
      languages: ['English'],
      geography: ['India'],
      default_duration_min: null,
      created_at: now,
      updated_at: now,
    },
    {
      profile_id: 'standalone_sitcoms',
      user_id: 'standalone',
      name: 'Sitcoms',
      description: 'Classic & modern sitcoms, comedy episodes, and office humor by language & region.',
      is_template: true,
      include_rules: {
        categories: ['entertainment'],
        subcategories: ['sitcoms', 'comedy'],
        keywords: ['sitcom', 'comedy series', 'funny episode'],
        creators: [],
      },
      exclude_rules: {
        categories: ['politics', 'news'],
        subcategories: ['political_news', 'celebrity'],
        keywords: ['clickbait', 'gossip'],
        creators: [],
      },
      weights: { sitcoms: 100 },
      languages: ['English'],
      geography: ['USA'],
      default_duration_min: null,
      created_at: now,
      updated_at: now,
    },
    {
      profile_id: 'standalone_learning',
      user_id: 'standalone',
      name: 'Learning',
      description: 'Deep-dive documentaries, tech talks, and science explainers without distractions.',
      is_template: true,
      include_rules: {
        categories: ['education', 'technology'],
        subcategories: ['documentaries', 'tech'],
        keywords: ['documentary', 'tutorial', 'deep dive'],
        creators: [],
      },
      exclude_rules: {
        categories: ['politics', 'news'],
        subcategories: ['political_news', 'celebrity'],
        keywords: ['clickbait', 'gossip', 'drama'],
        creators: [],
      },
      weights: { education: 60, technology: 40 },
      languages: ['English'],
      geography: ['Global'],
      default_duration_min: null,
      created_at: now,
      updated_at: now,
    },
    {
      profile_id: 'standalone_kids_4_7',
      user_id: 'standalone',
      name: 'Kids 4–7 (Early Learner)',
      description:
        'Kids Learning Profile (metadata-based Family Filter aid, not a parental-control guarantee; AI-label filter on): rhymes, phonics, gentle cartoons & animals.',
      is_template: true,
      include_rules: {
        categories: ['education', 'entertainment'],
        subcategories: ['kids_learning', 'cartoons'],
        keywords: ['kids learning', 'rhymes', 'bedtime stories', 'animals for kids'],
        creators: [],
      },
      exclude_rules: {
        categories: ['politics', 'news', 'violence'],
        subcategories: ['political_news', 'celebrity', 'thrillers'],
        keywords: ['horror', 'scary', 'prank', 'brainrot', 'skibidi'],
        creators: [],
      },
      weights: { education: 70, entertainment: 30 },
      languages: ['English'],
      geography: ['Global'],
      default_duration_min: 30,
      child_safe_age: 'kids_4_7',
      block_ai_content: true,
      created_at: now,
      updated_at: now,
    },
    {
      profile_id: 'standalone_kids_8_12',
      user_id: 'standalone',
      name: 'Kids 8–12 (Explorer)',
      description:
        'Kids Learning Profile (metadata-based Family Filter aid, not a parental-control guarantee; AI-label filter on): science experiments, space, crafts, math & wildlife.',
      is_template: true,
      include_rules: {
        categories: ['education', 'science'],
        subcategories: ['science_for_kids', 'documentaries'],
        keywords: ['science experiments for kids', 'space facts', 'diy crafts', 'wildlife'],
        creators: [],
      },
      exclude_rules: {
        categories: ['politics', 'news', 'violence'],
        subcategories: ['political_news', 'celebrity', 'thrillers'],
        keywords: ['horror', 'true crime', 'brainrot', 'gossip', 'clickbait'],
        creators: [],
      },
      weights: { education: 65, science: 35 },
      languages: ['English'],
      geography: ['Global'],
      default_duration_min: 45,
      child_safe_age: 'kids_8_12',
      block_ai_content: true,
      created_at: now,
      updated_at: now,
    },
    {
      profile_id: 'standalone_teen_13_16',
      user_id: 'standalone',
      name: 'Teen 13–16 (Safe Study & Fun)',
      description: 'Age-safe teen profile: coding, sports, music, study skills & clean comedy.',
      is_template: true,
      include_rules: {
        categories: ['education', 'technology', 'sports'],
        subcategories: ['learning', 'tech', 'sports'],
        keywords: ['study tips', 'coding for beginners', 'science explained', 'sports highlights'],
        creators: [],
      },
      exclude_rules: {
        categories: ['violence'],
        subcategories: ['political_news'],
        keywords: ['gambling', 'betting', '18+', 'nsfw'],
        creators: [],
      },
      weights: { education: 50, technology: 30, sports: 20 },
      languages: ['English'],
      geography: ['Global'],
      default_duration_min: 60,
      child_safe_age: 'teen_13_16',
      block_ai_content: false,
      created_at: now,
      updated_at: now,
    },
  ];
}

export function buildStandaloneActiveState(profileId: string): ActivePreference {
  return {
    user_id: 'standalone',
    profile_id: profileId,
    previous_profile_id: null,
    source: 'extension',
    activated_at: new Date().toISOString(),
    expires_at: null,
    version: 1,
  };
}
