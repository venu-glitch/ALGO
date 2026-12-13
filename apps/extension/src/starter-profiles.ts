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

export function buildStandaloneStarterProfiles(): PreferenceProfile[] {
  const now = new Date().toISOString();
  return [
    {
      profile_id: 'standalone_comedy',
      user_id: 'standalone',
      name: 'Comedy',
      description: 'Pure stand-up comedy, sketches, and satire — tailored by your language & place.',
      is_template: true,
      include_rules: {
        categories: ['entertainment'],
        subcategories: ['comedy', 'political_satire'],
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
      description: 'Gripping drama, short films, and web series — filtered by language & place.',
      is_template: true,
      include_rules: {
        categories: ['entertainment', 'emotional'],
        subcategories: ['drama'],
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
      description: 'Feel-good romantic comedies and light-hearted love stories by language & place.',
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
      description: 'Classic & modern sitcoms, comedy episodes, and office humor by language & place.',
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
