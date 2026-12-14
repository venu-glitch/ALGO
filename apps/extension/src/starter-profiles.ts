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
