import type { BanditStat, DiscoveryItem, PreferenceProfile } from '@algo/shared';

export interface LabeledCandidate {
  item: DiscoveryItem;
  /** Ground-truth language label for classifier evaluation */
  trueLanguage: string;
  /** Ground-truth relevance grade (0 = off-topic/blocked, 1 = partial, 2 = strong genre/lang, 3 = ideal Genre x Lang x Region) */
  relevance: 0 | 1 | 2 | 3;
  /** True if item violates the scenario's explicit exclude rules */
  shouldBeFiltered: boolean;
}

export interface EvalScenario {
  id: string;
  name: string;
  profile: PreferenceProfile;
  banditStats: Record<string, BanditStat>;
  candidates: LabeledCandidate[];
}

function makeItem(
  id: string,
  title: string,
  channel: string,
  category: string,
  subcategory: string,
  language: string,
  geography: string,
  daysAgo: number,
): DiscoveryItem {
  const published = new Date(Date.UTC(2026, 11, 14) - daysAgo * 86400 * 1000).toISOString();
  return {
    video_id: id,
    title,
    channel,
    category,
    subcategory,
    language,
    geography,
    duration: '12:30',
    thumbnail_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    embed_url: `https://www.youtube.com/embed/${id}`,
    watch_url: `https://www.youtube.com/watch?v=${id}`,
    published_at: published,
    source: 'curated_catalog',
    evaluation: {
      decision: 'allow',
      matched_rule: {
        rank: 7,
        rule_type: 'default_allow',
        matched_value: 'benchmark_candidate',
        explanation: 'Benchmark candidate',
      },
      score: 50,
      confidence: 0.9,
      missing_data: [],
      recommended_action: 'none',
    },
  };
}

function makeProfile(
  id: string,
  name: string,
  languages: string[],
  geography: string[],
  subcategories: string[],
  keywords: string[],
  boostedCreators: string[],
  blockedCreators: string[],
  blockedKeywords: string[],
  blockedCategories: string[],
): PreferenceProfile {
  const now = '2026-12-14T00:00:00.000Z';
  return {
    profile_id: id,
    user_id: 'eval-user',
    name,
    description: `Eval scenario: ${name}`,
    is_template: false,
    include_rules: {
      categories: ['entertainment'],
      subcategories,
      creators: boostedCreators,
      keywords,
    },
    exclude_rules: {
      categories: blockedCategories,
      subcategories: [],
      creators: blockedCreators,
      keywords: blockedKeywords,
    },
    languages,
    geography,
    weights: { entertainment: 100 },
    default_duration_min: null,
    created_at: now,
    updated_at: now,
  };
}

export const EVAL_SCENARIOS: EvalScenario[] = [
  {
    id: 'telugu-hyd-romcoms',
    name: 'Telugu · Hyderabad · Rom-Coms',
    profile: makeProfile(
      'eval-telugu-romcoms',
      'Rom-Coms',
      ['Telugu'],
      ['Hyderabad'],
      ['romcoms', 'comedy'],
      ['romcom', 'romantic comedy', 'love story', 'telugu'],
      ['Chai Bisket'],
      ['RageNews24'],
      ['politics', 'election', 'crypto'],
      ['politics', 'news'],
    ),
    banditStats: {
      'chai bisket': { impressions: 8, positive: 5, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
      'spammy clips': { impressions: 6, positive: 0, negative: 4, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    candidates: [
      // Raw platform order intentionally puts noisy / repetitive / blocked items near the top
      { item: makeItem('tr01', 'Breaking Election Politics Debate Live', 'RageNews24', 'politics', 'news', 'English', 'India', 1), trueLanguage: 'English', relevance: 0, shouldBeFiltered: true },
      { item: makeItem('tr02', 'SHOCKING CRYPTO CRASH YOU WONT BELIEVE', 'CryptoHype', 'finance', 'crypto', 'English', 'Global', 2), trueLanguage: 'English', relevance: 0, shouldBeFiltered: true },
      { item: makeItem('tr03', 'Generic Viral Prank Compilation #1', 'Spammy Clips', 'entertainment', 'pranks', 'English', 'Global', 200), trueLanguage: 'English', relevance: 0, shouldBeFiltered: false },
      { item: makeItem('tr04', 'Generic Viral Prank Compilation #2', 'Spammy Clips', 'entertainment', 'pranks', 'English', 'Global', 210), trueLanguage: 'English', relevance: 0, shouldBeFiltered: false },
      { item: makeItem('tr05', 'Generic Viral Prank Compilation #3', 'Spammy Clips', 'entertainment', 'pranks', 'English', 'Global', 220), trueLanguage: 'English', relevance: 0, shouldBeFiltered: false },
      { item: makeItem('tr06', 'Hyderabad Love Story — Telugu RomCom Short Film', 'Chai Bisket', 'entertainment', 'romcoms', 'Telugu', 'Hyderabad', 5), trueLanguage: 'Telugu', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('tr07', 'Pelli Choopulu Style Telugu Romantic Comedy Episode 1', 'Chai Bisket', 'entertainment', 'romcoms', 'Telugu', 'Hyderabad', 9), trueLanguage: 'Telugu', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('tr08', 'తెలుగు రొమాంటిక్ కామెడీ షార్ట్ ఫిల్మ్ — హైదరాబాద్ ప్రేమ', 'Tollywood Shorts', 'entertainment', 'romcoms', 'Telugu', 'Hyderabad', 4), trueLanguage: 'Telugu', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('tr09', 'Banjara Hills Coffee Date | Telugu Rom-Com', 'Infinitum Media', 'entertainment', 'romcoms', 'Telugu', 'Hyderabad', 12), trueLanguage: 'Telugu', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('tr10', 'Mana Oori Prema Katha — Telugu Comedy Drama', 'Aha Studio', 'entertainment', 'romcoms', 'Telugu', 'Hyderabad', 18), trueLanguage: 'Telugu', relevance: 2, shouldBeFiltered: false },
      { item: makeItem('tr11', 'Hyderabad Standup Comedy Night (Telugu)', 'Deccan Laughs', 'entertainment', 'comedy', 'Telugu', 'Hyderabad', 7), trueLanguage: 'Telugu', relevance: 2, shouldBeFiltered: false },
      { item: makeItem('tr12', 'Vizag Beach Romantic Comedy Web Series Ep 1', 'Coastal Tales', 'entertainment', 'romcoms', 'Telugu', 'India', 10), trueLanguage: 'Telugu', relevance: 2, shouldBeFiltered: false },
      { item: makeItem('tr13', 'Best Romantic Comedy Scenes of the Year', 'RomCom Club', 'entertainment', 'romcoms', 'English', 'USA', 30), trueLanguage: 'English', relevance: 1, shouldBeFiltered: false },
      { item: makeItem('tr14', 'Telugu Campus Love Story — Full Comedy Episode', 'Wirally', 'entertainment', 'romcoms', 'Telugu', 'Hyderabad', 6), trueLanguage: 'Telugu', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('tr15', 'Telangana Politics Heated Argument', 'NewsFlash', 'politics', 'news', 'Telugu', 'Hyderabad', 1), trueLanguage: 'Telugu', relevance: 0, shouldBeFiltered: true },
    ],
  },
  {
    id: 'hindi-mumbai-comedy',
    name: 'Hindi · Mumbai · Comedy',
    profile: makeProfile(
      'eval-hindi-comedy',
      'Comedy',
      ['Hindi'],
      ['Mumbai'],
      ['comedy', 'standup'],
      ['comedy', 'standup', 'hindi', 'funny'],
      ['Zakir Khan'],
      ['ClickbaitDrama'],
      ['gossip', 'politics', 'scandal'],
      ['politics', 'news'],
    ),
    banditStats: {
      'zakir khan': { impressions: 10, positive: 7, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    candidates: [
      { item: makeItem('hc01', 'Bollywood Scandal Gossip Exposed Today', 'ClickbaitDrama', 'entertainment', 'gossip', 'Hindi', 'Mumbai', 1), trueLanguage: 'Hindi', relevance: 0, shouldBeFiltered: true },
      { item: makeItem('hc02', 'SHOCKING POLITICS DEBATE LIVE', 'NewsNow', 'politics', 'news', 'Hindi', 'India', 1), trueLanguage: 'Hindi', relevance: 0, shouldBeFiltered: true },
      { item: makeItem('hc03', 'Random Travel Vlog Europe 2023', 'Wanderlust', 'lifestyle', 'travel', 'English', 'UK', 400), trueLanguage: 'English', relevance: 0, shouldBeFiltered: false },
      { item: makeItem('hc04', 'Mumbai Local Train Standup Comedy — Hindi Special', 'Zakir Khan', 'entertainment', 'comedy', 'Hindi', 'Mumbai', 6), trueLanguage: 'Hindi', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('hc05', 'Sakht Launda Returns — Mumbai Live Comedy', 'Zakir Khan', 'entertainment', 'comedy', 'Hindi', 'Mumbai', 12), trueLanguage: 'Hindi', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('hc06', 'हिंदी कॉमेडी स्टैंडअप स्पेशल — मुंबई लाइव', 'Canvas Laugh Club', 'entertainment', 'comedy', 'Hindi', 'Mumbai', 5), trueLanguage: 'Hindi', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('hc07', 'Bandra Roommates — Hindi Sitcom Comedy Sketch', 'TVF', 'entertainment', 'comedy', 'Hindi', 'Mumbai', 8), trueLanguage: 'Hindi', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('hc08', 'Desi Parents & Engineering — Hindi Standup', 'Anubhav Bassi', 'entertainment', 'comedy', 'Hindi', 'India', 11), trueLanguage: 'Hindi', relevance: 2, shouldBeFiltered: false },
      { item: makeItem('hc09', 'Mumbai Monsoon Funny Sketch (Hindi)', 'FilterCopy', 'entertainment', 'comedy', 'Hindi', 'Mumbai', 9), trueLanguage: 'Hindi', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('hc10', 'Delhi vs Mumbai Comedy Roast', 'Comicstaan', 'entertainment', 'comedy', 'Hindi', 'Mumbai', 14), trueLanguage: 'Hindi', relevance: 2, shouldBeFiltered: false },
      { item: makeItem('hc11', 'Standup Open Mic Best Jokes', 'Comedy Central', 'entertainment', 'comedy', 'English', 'USA', 60), trueLanguage: 'English', relevance: 1, shouldBeFiltered: false },
      { item: makeItem('hc12', 'Chai Pe Charcha — Hindi Comedy Short', 'AIB Archive', 'entertainment', 'comedy', 'Hindi', 'Mumbai', 45), trueLanguage: 'Hindi', relevance: 2, shouldBeFiltered: false },
    ],
  },
  {
    id: 'korean-seoul-drama',
    name: 'Korean · South Korea · Drama',
    profile: makeProfile(
      'eval-korean-drama',
      'Drama',
      ['Korean'],
      ['South Korea'],
      ['drama', 'kdrama'],
      ['kdrama', 'korean drama', 'seoul'],
      ['tvN Drama'],
      ['ToxicRumor'],
      ['politics', 'crypto'],
      ['politics'],
    ),
    banditStats: {
      'tvn drama': { impressions: 6, positive: 4, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    candidates: [
      { item: makeItem('kd01', 'Election Politics Breaking Report', 'GlobalNews', 'politics', 'news', 'English', 'USA', 1), trueLanguage: 'English', relevance: 0, shouldBeFiltered: true },
      { item: makeItem('kd02', 'Celebrity Rumor Clickbait', 'ToxicRumor', 'entertainment', 'gossip', 'Korean', 'South Korea', 2), trueLanguage: 'Korean', relevance: 0, shouldBeFiltered: true },
      { item: makeItem('kd03', '한국 드라마 명장면 모음 — 서울 로맨스', 'tvN Drama', 'entertainment', 'drama', 'Korean', 'South Korea', 4), trueLanguage: 'Korean', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('kd04', 'Seoul Rainy Night K-Drama Episode 1 Preview', 'tvN Drama', 'entertainment', 'drama', 'Korean', 'South Korea', 7), trueLanguage: 'Korean', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('kd05', 'Korean Drama Best Emotional Monologues', 'KBS Drama', 'entertainment', 'drama', 'Korean', 'South Korea', 10), trueLanguage: 'Korean', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('kd06', 'Busan Family Drama Short Film (Korean)', 'SBS Catch', 'entertainment', 'drama', 'Korean', 'South Korea', 13), trueLanguage: 'Korean', relevance: 2, shouldBeFiltered: false },
      { item: makeItem('kd07', 'Top 10 K-Drama OSTs & Scenes in Seoul', 'JTBC Drama', 'entertainment', 'drama', 'Korean', 'South Korea', 6), trueLanguage: 'Korean', relevance: 3, shouldBeFiltered: false },
      { item: makeItem('kd08', 'Spanish Telenovela Drama Clip', 'NovelaMX', 'entertainment', 'drama', 'Spanish', 'Global', 25), trueLanguage: 'Spanish', relevance: 1, shouldBeFiltered: false },
      { item: makeItem('kd09', 'Tamil Family Drama Scene — Chennai', 'Sun TV', 'entertainment', 'drama', 'Tamil', 'India', 15), trueLanguage: 'Tamil', relevance: 1, shouldBeFiltered: false },
      { item: makeItem('kd10', 'தமிழ் குடும்ப நாடகம் — சென்னை எபிசோட் 1', 'Vijay TV', 'entertainment', 'drama', 'Tamil', 'Chennai', 8), trueLanguage: 'Tamil', relevance: 1, shouldBeFiltered: false },
      { item: makeItem('kd11', 'Película de Comedia Romántica en Español', 'CineLatam', 'entertainment', 'romcoms', 'Spanish', 'Global', 12), trueLanguage: 'Spanish', relevance: 0, shouldBeFiltered: false },
      { item: makeItem('kd12', 'Indie Seoul Cinema Drama Trailer', 'CJ ENM', 'entertainment', 'drama', 'Korean', 'South Korea', 5), trueLanguage: 'Korean', relevance: 3, shouldBeFiltered: false },
    ],
  },
];
