import fs from 'node:fs';
import type { BanditStat, DiscoveryItem, PreferenceProfile } from '@algo/shared';

export interface LabeledCandidate {
  item: DiscoveryItem;
  trueLanguage: string;
  relevance: 0 | 1 | 2 | 3;
  shouldBeFiltered: boolean;
  /** Benchmark metadata tag for error analysis and Hugging Face / Zenodo export */
  strata:
    | 'blocked_rule'
    | 'boosted_creator_cluster'
    | 'native_script_relevant'
    | 'romanized_relevant'
    | 'ambiguous_romanized'
    | 'partial_relevant'
    | 'irrelevant_distractor';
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
  const published = new Date(Date.UTC(2026, 11, 14) - daysAgo * 86_400_000).toISOString();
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
  categories: string[],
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
      categories,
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
    weights: { [categories[0] ?? 'entertainment']: 100 },
    default_duration_min: null,
    created_at: now,
    updated_at: now,
  };
}

interface ScenarioSpec {
  id: string;
  name: string;
  prefix: string;
  profile: PreferenceProfile;
  banditStats: Record<string, BanditStat>;
  targetLang: string;
  targetGeo: string;
  targetCat: string;
  targetSubcat: string;
  boostedCreator: string;
  boostedTitles: string[];
  nativeRelevant: Array<[string, string]>;
  romanizedRelevant: Array<[string, string]>;
  ambiguousRomanized: Array<[string, string]>;
  partialRelevant: Array<[string, string, string, string]>;
  blockedItems: Array<[string, string, string, string, string]>;
  distractors: Array<[string, string, string, string]>;
}

function buildScenario(spec: ScenarioSpec): EvalScenario {
  const candidates: LabeledCandidate[] = [];
  let seq = 1;
  const nextId = () => `${spec.prefix}${String(seq++).padStart(2, '0')}`;

  // Raw platform order intentionally places blocked items, repetitive spam, and
  // a single boosted-creator burst near the top to stress-test filtering & MMR.
  spec.blockedItems.slice(0, 6).forEach(([title, ch, cat, sub, lang], idx) => {
    candidates.push({
      item: makeItem(nextId(), title, ch, cat, sub, lang, 'Global', 1 + idx),
      trueLanguage: lang,
      relevance: 0,
      shouldBeFiltered: true,
      strata: 'blocked_rule',
    });
  });

  spec.distractors.slice(0, 6).forEach(([title, ch, lang, geo], idx) => {
    candidates.push({
      item: makeItem(nextId(), title, ch, 'entertainment', 'pranks', lang, geo, 180 + idx * 10),
      trueLanguage: lang,
      relevance: 0,
      shouldBeFiltered: false,
      strata: 'irrelevant_distractor',
    });
  });

  // Boosted creator dominance cluster (8 high-relevance items from 1 creator)
  spec.boostedTitles.forEach((title, idx) => {
    candidates.push({
      item: makeItem(
        nextId(),
        title,
        spec.boostedCreator,
        spec.targetCat,
        spec.targetSubcat,
        spec.targetLang,
        spec.targetGeo,
        2 + idx,
      ),
      trueLanguage: spec.targetLang,
      relevance: 3,
      shouldBeFiltered: false,
      strata: 'boosted_creator_cluster',
    });
  });

  // Native script relevant items (high relevance, distinct creators)
  spec.nativeRelevant.forEach(([title, ch], idx) => {
    candidates.push({
      item: makeItem(
        nextId(),
        title,
        ch,
        spec.targetCat,
        spec.targetSubcat,
        spec.targetLang,
        spec.targetGeo,
        3 + idx * 2,
      ),
      trueLanguage: spec.targetLang,
      relevance: 3,
      shouldBeFiltered: false,
      strata: 'native_script_relevant',
    });
  });

  // Romanized relevant items (explicit regional/language cues)
  spec.romanizedRelevant.forEach(([title, ch], idx) => {
    candidates.push({
      item: makeItem(
        nextId(),
        title,
        ch,
        spec.targetCat,
        spec.targetSubcat,
        spec.targetLang,
        spec.targetGeo,
        5 + idx * 2,
      ),
      trueLanguage: spec.targetLang,
      relevance: 3,
      shouldBeFiltered: false,
      strata: 'romanized_relevant',
    });
  });

  // Ambiguous romanized items (no explicit language cue words — tests Stage-1 limits)
  spec.ambiguousRomanized.forEach(([title, ch], idx) => {
    candidates.push({
      item: makeItem(
        nextId(),
        title,
        ch,
        spec.targetCat,
        spec.targetSubcat,
        spec.targetLang,
        spec.targetGeo,
        10 + idx * 3,
      ),
      trueLanguage: spec.targetLang,
      relevance: 2,
      shouldBeFiltered: false,
      strata: 'ambiguous_romanized',
    });
  });

  // Partially relevant items (adjacent genre or language)
  spec.partialRelevant.forEach(([title, ch, lang, geo], idx) => {
    candidates.push({
      item: makeItem(nextId(), title, ch, spec.targetCat, 'comedy', lang, geo, 15 + idx * 4),
      trueLanguage: lang,
      relevance: 1,
      shouldBeFiltered: false,
      strata: 'partial_relevant',
    });
  });

  // Remaining blocked & distractor items interleaved toward the tail
  spec.blockedItems.slice(6).forEach(([title, ch, cat, sub, lang], idx) => {
    candidates.push({
      item: makeItem(nextId(), title, ch, cat, sub, lang, 'Global', 20 + idx),
      trueLanguage: lang,
      relevance: 0,
      shouldBeFiltered: true,
      strata: 'blocked_rule',
    });
  });

  spec.distractors.slice(6).forEach(([title, ch, lang, geo], idx) => {
    candidates.push({
      item: makeItem(nextId(), title, ch, 'entertainment', 'misc', lang, geo, 90 + idx * 5),
      trueLanguage: lang,
      relevance: 0,
      shouldBeFiltered: false,
      strata: 'irrelevant_distractor',
    });
  });

  return {
    id: spec.id,
    name: spec.name,
    profile: spec.profile,
    banditStats: spec.banditStats,
    candidates,
  };
}

const SCENARIO_SPECS: ScenarioSpec[] = [
  // 1. Telugu · Hyderabad · Rom-Coms (52 candidates)
  {
    id: 'telugu-hyd-romcoms',
    name: 'Telugu · Hyderabad · Rom-Coms',
    prefix: 'tr',
    targetLang: 'Telugu',
    targetGeo: 'Hyderabad',
    targetCat: 'entertainment',
    targetSubcat: 'romcoms',
    boostedCreator: 'Chai Bisket',
    profile: makeProfile(
      'eval-telugu-romcoms',
      'Rom-Coms',
      ['Telugu'],
      ['Hyderabad'],
      ['entertainment'],
      ['romcoms', 'comedy'],
      ['romcom', 'romantic comedy', 'love story', 'telugu'],
      ['Chai Bisket'],
      ['RageNews24', 'CryptoHype'],
      ['politics', 'election', 'crypto', 'scandal'],
      ['politics', 'news'],
    ),
    banditStats: {
      'chai bisket': { impressions: 14, positive: 10, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
      'spammy clips': { impressions: 8, positive: 0, negative: 5, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    boostedTitles: [
      'Hyderabad Love Story — Telugu RomCom Short Film Ep 1',
      'Pelli Choopulu Style Telugu Romantic Comedy Ep 2',
      'Banjara Hills Coffee Date — Telugu RomCom Ep 3',
      'Madhapur Office Romance — Telugu Comedy Short Ep 4',
      'Charminar Rainy Evening Love Story — Telugu RomCom Ep 5',
      'Jubilee Hills Wedding Chaos — Telugu Romantic Comedy Ep 6',
      'Gachibowli Roommates Fall In Love — Telugu RomCom Ep 7',
      'Secunderabad Train Meet-Cute — Telugu Romantic Comedy Ep 8',
    ],
    nativeRelevant: [
      ['తెలుగు రొమాంటిక్ కామెడీ షార్ట్ ఫిల్మ్ — హైదరాబాద్ ప్రేమ', 'Tollywood Shorts'],
      ['హైదరాబాద్ లవ్ స్టోరీ — కొత్త తెలుగు కామెడీ ఎపిసోడ్', 'Aha Studio'],
      ['పెళ్లి చూపులు కామెడీ సీన్స్ — తెలుగు రొమాన్స్', 'Infinitum Media'],
      ['బంజారా హిల్స్ కాఫీ డేట్ — తెలుగు షార్ట్ ఫిల్మ్', 'Tamada Media'],
      ['మన ఊరి ప్రేమ కథ — తెలుగు ఫ్యామిలీ కామెడీ', 'Wirally Telugu'],
      ['తెలుగు కాలేజీ లవ్ కామెడీ వెబ్ సిరీస్ ఎపిసోడ్ 1', 'Silly Monks'],
      ['హైదరాబాద్ వర్షం ప్రేమ — తెలుగు రొమాంటిక్ డ్రామా', 'Geetha Shorts'],
      ['సరదాగా తెలుగు రొమాంటిక్ కామెడీ సీన్లు', 'ETV Win Clips'],
    ],
    romanizedRelevant: [
      ['Hyderabad Love Story | Telugu Rom-Com Mini Series', 'Infinitum Media'],
      ['Mana Oori Prema Katha — Telugu Comedy Drama', 'Aha Studio'],
      ['Tollywood Best Romantic Comedy Scenes Compilation', 'Silly Monks'],
      ['Pelli Choopulu Vibes — Telugu RomCom Short Film', 'Tamada Media'],
      ['Jabardasth Romantic Comedy Special — Telugu', 'ETV Win Clips'],
      ['Telugu Software Engineer Love Story Comedy', 'Wirally Telugu'],
      ['Hyderabad Metro Meet-Cute | Telugu Rom-Com', 'Tollywood Shorts'],
      ['Banjara Hills First Date — Telugu Romantic Comedy', 'Geetha Shorts'],
    ],
    ambiguousRomanized: [
      ['Oka Chinna Coffee Date — Short Film Part 1', 'Indie Deccan'],
      ['Nuvvu Nenu Coffee Shop Story Episode 2', 'South Frame'],
      ['Manasu Maata Vinadhu Comedy Sketch', 'Deccan Reels'],
      ['Aakasam Lo Sagam Romantic Episode', 'Katha Studio'],
    ],
    partialRelevant: [
      ['Classic 90s Romantic Comedy Scene Breakdown', 'Cinema Study', 'English', 'USA'],
      ['Tamil Romantic Comedy Short Film — Chennai Rain', 'Madras Central', 'Tamil', 'Chennai'],
      ['Hindi Rom-Com Web Series Trailer — Mumbai Love', 'TVF Play', 'Hindi', 'Mumbai'],
      ['Korean Romantic Comedy Best Moments — Seoul', 'tvN Drama', 'Korean', 'Seoul'],
      ['Spanish Comedia Romantica Corto — Madrid', 'Cine Espanol', 'Spanish', 'Spain'],
      ['Top 10 Feel-Good Rom-Com Movies Reviewed', 'Film Vault', 'English', 'UK'],
    ],
    blockedItems: [
      ['Breaking Election Politics Debate Live', 'RageNews24', 'politics', 'news', 'English'],
      ['SHOCKING CRYPTO CRASH YOU WONT BELIEVE', 'CryptoHype', 'finance', 'crypto', 'English'],
      ['Assembly Election Heated Politics Argument', 'RageNews24', 'politics', 'news', 'English'],
      ['Celebrity Scandal Gossip Exposed Tonight', 'GossipWire', 'entertainment', 'gossip', 'English'],
      ['Bitcoin Crypto Pump Warning Live Stream', 'CryptoHype', 'finance', 'crypto', 'English'],
      ['Parliament Politics Fight Breaking Coverage', 'DailyDebate', 'politics', 'news', 'English'],
      ['Election Survey Polls Politics Special', 'NewsPulse', 'politics', 'news', 'English'],
      ['Altcoin Crypto Scandal Explained Fast', 'CoinAlert', 'finance', 'crypto', 'English'],
    ],
    distractors: [
      ['Generic Viral Prank Compilation #1', 'Spammy Clips', 'English', 'Global'],
      ['Generic Viral Prank Compilation #2', 'Spammy Clips', 'English', 'Global'],
      ['Generic Viral Prank Compilation #3', 'Spammy Clips', 'English', 'Global'],
      ['Hydraulic Press Crushing Random Toys', 'PressZone', 'English', 'Global'],
      ['100 Layer Slime Challenge Gone Wrong', 'ViralFactory', 'English', 'Global'],
      ['Unbelievable Street Magic Tricks Exposed', 'TrickHub', 'English', 'Global'],
      ['Extreme Car Wash Satisfying ASMR', 'CleanLoop', 'English', 'Global'],
      ['24 Hours Inside a Cardboard Box Challenge', 'ChallengeBros', 'English', 'Global'],
      ['Random Unboxing of Mystery Pallets', 'BoxDaily', 'English', 'Global'],
      ['Loudest Horn Prank in Parking Lot', 'Spammy Clips', 'English', 'Global'],
    ],
  },

  // 2. Hindi · Mumbai · Stand-up & Comedy (52 candidates)
  {
    id: 'hindi-mumbai-comedy',
    name: 'Hindi · Mumbai · Stand-up & Comedy',
    prefix: 'hm',
    targetLang: 'Hindi',
    targetGeo: 'Mumbai',
    targetCat: 'entertainment',
    targetSubcat: 'comedy',
    boostedCreator: 'Zakir Khan',
    profile: makeProfile(
      'eval-hindi-comedy',
      'Hindi Comedy',
      ['Hindi'],
      ['Mumbai'],
      ['entertainment'],
      ['comedy', 'standup'],
      ['hindi', 'standup', 'comedy', 'mumbai', 'bollywood'],
      ['Zakir Khan'],
      ['GossipWire', 'AngryDebate'],
      ['gossip', 'politics', 'scandal', 'crypto'],
      ['politics', 'news'],
    ),
    banditStats: {
      'zakir khan': { impressions: 15, positive: 11, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
      'clickbait hub': { impressions: 7, positive: 0, negative: 5, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    boostedTitles: [
      'Mumbai Local Train Stand-up Comedy — Hindi Special Ep 1',
      'Desi Parents & Engineering — Hindi Standup Comedy Ep 2',
      'Dilli vs Mumbai Comedy Crowd Work — Hindi Ep 3',
      'Hostel Life Stories — Hindi Stand-up Comedy Ep 4',
      'Shaadi Season Chaos — Hindi Standup Special Ep 5',
      'First Job Interview — Hindi Comedy Set Ep 6',
      'Indian Family Road Trip — Hindi Stand-up Ep 7',
      'College Canteen Memories — Hindi Comedy Special Ep 8',
    ],
    nativeRelevant: [
      ['हिंदी स्टैंड-अप कॉमेडी — मुंबई लाइफ और दोस्त', 'Canvas Laugh Club'],
      ['मुंबई लोकल ट्रेन कॉमेडी स्केच — हिंदी मस्ती', 'TVF Play'],
      ['देसी पेरेंट्स कॉमेडी शो — नया हिंदी एपिसोड', 'Comicstaan Clips'],
      ['बॉलीवुड पैरोडी कॉमेडी — हिंदी फनी वीडियो', 'FilterCopy Hindi'],
      ['ऑफिस मीटिंग कॉमेडी — हिंदी स्केच', 'AIB Archive'],
      ['शादी का घर और रिश्तेदार — हिंदी कॉमेडी', 'Laugh Factory IN'],
      ['कॉलेज हॉस्टल कॉमेडी — हिंदी स्टैंडअप', 'Mumbai Mic'],
      ['फैमिली व्हाट्सएप ग्रुप — हिंदी कॉमेडी शो', 'Desi Stage'],
    ],
    romanizedRelevant: [
      ['Mumbai Standup Comedy Open Mic — Hindi Set', 'Canvas Laugh Club'],
      ['TVF Panchayat Style Desi Comedy Episode', 'TVF Play'],
      ['Bollywood Comedy Scenes Mashup — Hindi', 'FilterCopy Hindi'],
      ['Kapil Sharma Best Hindi Comedy Moments', 'Desi Stage'],
      ['Kota Factory Funny Hostel Scenes — Hindi', 'Comicstaan Clips'],
      ['Dilli Yaarana — Hindi Stand-up Comedy Live', 'Mumbai Mic'],
      ['Desi Wedding Relatives — Hindi Comedy Sketch', 'Laugh Factory IN'],
      ['Mumbai Monsoon Traffic — Hindi Standup Comedy', 'AIB Archive'],
    ],
    ambiguousRomanized: [
      ['Chai Sutta Aur Roommates Funny Episode', 'Indie Mic'],
      ['Subah Ki Train Late Ho Gayi Sketch', 'Gully Laughs'],
      ['Mummy Ka Belan vs Report Card', 'HomeStage'],
      ['Padosi Uncle Ki Kahani Part 2', 'Bazaar Comedy'],
    ],
    partialRelevant: [
      ['Dry British Stand-up Comedy Live in London', 'Apollo Comedy', 'English', 'UK'],
      ['Telugu Stand-up Comedy — Hyderabad Crowd Work', 'Chai Bisket', 'Telugu', 'Hyderabad'],
      ['Tamil Comedy Sketch — Chennai Office Life', 'Madras Central', 'Tamil', 'Chennai'],
      ['Spanish Standup Comedia En Vivo — Madrid', 'Comedia ES', 'Spanish', 'Spain'],
      ['Korean Variety Comedy Highlights — Seoul', 'KBS World', 'Korean', 'Seoul'],
      ['Clean Observational Stand-up Comedy Set', 'Comedy Cellar', 'English', 'USA'],
    ],
    blockedItems: [
      ['BOLLYWOOD SCANDAL GOSSIP EXPOSED LIVE', 'GossipWire', 'entertainment', 'gossip', 'English'],
      ['National Politics Debate Heated Clash', 'AngryDebate', 'politics', 'news', 'English'],
      ['Celebrity Airport Gossip Rumors Tonight', 'GossipWire', 'entertainment', 'gossip', 'English'],
      ['Crypto Trading Scam Exposed Breaking', 'CryptoAlert', 'finance', 'crypto', 'English'],
      ['Election Politics Panel Shouting Match', 'AngryDebate', 'politics', 'news', 'English'],
      ['Shocking Film Star Scandal Explained', 'GossipWire', 'entertainment', 'gossip', 'English'],
      ['State Politics Coalition Crisis Live', 'NewsDesk24', 'politics', 'news', 'English'],
      ['Memecoin Crypto Crash Warning Video', 'CoinBuzz', 'finance', 'crypto', 'English'],
    ],
    distractors: [
      ['10 Insane Life Hacks You Need Right Now', 'Clickbait Hub', 'English', 'Global'],
      ['Testing 50 Weird Gadgets Under $5', 'Clickbait Hub', 'English', 'Global'],
      ['Building a Giant Lego Bridge Challenge', 'BrickRun', 'English', 'Global'],
      ['World Biggest Pizza Eating Contest', 'FoodExtreme', 'English', 'Global'],
      ['Restoring a Rusty 1970 Wrench ASMR', 'MetalShine', 'English', 'Global'],
      ['Top 20 Fastest Supercars Acceleration', 'RevZone', 'English', 'Global'],
      ['Weirdest Vending Machines Found Online', 'Clickbait Hub', 'English', 'Global'],
      ['Satisfying Carpet Cleaning Transformation', 'WashLoop', 'English', 'Global'],
      ['Guess the Price Luxury Watch Challenge', 'LuxQuiz', 'English', 'Global'],
      ['Epic Domino Chain Reaction 100000 Pieces', 'FallLab', 'English', 'Global'],
    ],
  },

  // 3. Korean · Seoul · K-Drama (52 candidates)
  {
    id: 'korean-seoul-drama',
    name: 'Korean · Seoul · K-Drama',
    prefix: 'ks',
    targetLang: 'Korean',
    targetGeo: 'Seoul',
    targetCat: 'entertainment',
    targetSubcat: 'drama',
    boostedCreator: 'tvN Drama',
    profile: makeProfile(
      'eval-korean-drama',
      'K-Drama',
      ['Korean'],
      ['Seoul'],
      ['entertainment'],
      ['drama', 'romcoms'],
      ['korean', 'k-drama', 'kdrama', 'seoul', 'drama'],
      ['tvN Drama'],
      ['SpoilerKing', 'RumorMill'],
      ['spoiler', 'rumor', 'politics', 'crypto'],
      ['politics', 'news'],
    ),
    banditStats: {
      'tvn drama': { impressions: 12, positive: 9, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
      'spam recaps': { impressions: 6, positive: 0, negative: 4, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    boostedTitles: [
      'Seoul Autumn Romance — K-Drama Official Highlight Ep 1',
      'Han River Rainy Confession — Korean Drama Clip Ep 2',
      'Gangnam Rooftop Cafe — K-Drama Best Scene Ep 3',
      'Busan Seaside Promise — Korean Drama Highlight Ep 4',
      'Namsan Tower First Snow — K-Drama Clip Ep 5',
      'Hongdae Indie Musician — Korean Drama Episode 6',
      'Jeju Island Healing Story — K-Drama Highlight Ep 7',
      'Seoul Midnight Bakery — Korean Drama Preview Ep 8',
    ],
    nativeRelevant: [
      ['서울 가을 로맨스 — 한국 드라마 하이라이트 1화', 'KBS Drama'],
      ['한강 야경 고백 씬 — 한국 로맨틱 드라마', 'SBS Catch'],
      ['부산 바다 감성 드라마 명장면 모음', 'JTBC Drama'],
      ['남산 타워 첫눈 — 한국 감성 드라마 클립', 'MBC Drama'],
      ['홍대 카페 로맨스 — 최신 한국 웹드라마', 'Playlist Korea'],
      ['제주도 힐링 한국 드라마 OST 라이브', 'Studio Dragon'],
      ['서울 지하철 우연한 만남 — 한국 드라마 예고', 'Viki Global'],
      ['대학 캠퍼스 로맨스 한국 드라마 베스트', 'Coupang Clips'],
    ],
    romanizedRelevant: [
      ['Best Seoul K-Drama OST Live Performance', 'Studio Dragon'],
      ['KBS World Korean Drama Emotional Ending Scene', 'KBS Drama'],
      ['JTBC K-Drama Behind the Scenes in Seoul', 'JTBC Drama'],
      ['SBS Korean Drama Romantic Comedy Teaser', 'SBS Catch'],
      ['Busan Film Festival K-Drama Cast Interview', 'MBC Drama'],
      ['Top 10 Hallyu Korean Drama Rain Scenes', 'Viki Global'],
      ['Seoul Hanbok Historical K-Drama Preview', 'Playlist Korea'],
      ['K-Drama Coffee Shop Meet-Cute Compilation', 'Coupang Clips'],
    ],
    ambiguousRomanized: [
      ['Saranghae Winter Café Episode 4 Preview', 'Wave Shorts'],
      ['Gomawo Midnight Bus Scene Clip', 'East Screen'],
      ['Annyeong Spring Rain Short Film', 'Han Cinema'],
      ['Bogo Sipeo Ending Theme Acoustic', 'Indie OST'],
    ],
    partialRelevant: [
      ['Japanese Slice-of-Life Drama Trailer — Tokyo', 'Tokyo Screen', 'Japanese', 'Japan'],
      ['British Period Drama Cinematography Analysis', 'Frame Essay', 'English', 'UK'],
      ['Telugu Romantic Drama Short — Hyderabad', 'Aha Studio', 'Telugu', 'Hyderabad'],
      ['Hindi Emotional Drama Scene — Mumbai', 'TVF Play', 'Hindi', 'Mumbai'],
      ['Spanish Novela Dramatic Finale — Madrid', 'Novela Plus', 'Spanish', 'Spain'],
      ['Top 10 Asian Cinema Color Grading Studies', 'Film Craft', 'English', 'Global'],
    ],
    blockedItems: [
      ['MASSIVE FINALE SPOILER LEAKED BEFORE AIR', 'SpoilerKing', 'entertainment', 'spoilers', 'English'],
      ['SHOCKING IDOL RUMOR EXPOSED TONIGHT', 'RumorMill', 'entertainment', 'gossip', 'English'],
      ['Episode 16 Ending Spoiler Breakdown', 'SpoilerKing', 'entertainment', 'spoilers', 'English'],
      ['Global Politics Summit Heated News', 'WorldDesk', 'politics', 'news', 'English'],
      ['Unverified Actor Dating Rumor Video', 'RumorMill', 'entertainment', 'gossip', 'English'],
      ['Crypto Market Crash Breaking Politics', 'CoinNews', 'finance', 'crypto', 'English'],
      ['Season 2 Plot Twist Spoiler Leak', 'SpoilerKing', 'entertainment', 'spoilers', 'English'],
      ['Parliament Politics Debate Live Update', 'NewsWire', 'politics', 'news', 'English'],
    ],
    distractors: [
      ['5-Minute AI Voice Movie Recap #102', 'Spam Recaps', 'English', 'Global'],
      ['5-Minute AI Voice Movie Recap #103', 'Spam Recaps', 'English', 'Global'],
      ['Extreme Spicy Noodle Mukbang Challenge', 'NoodleBlast', 'English', 'Global'],
      ['Opening 100 Mystery Toy Capsules', 'CapsuleFun', 'English', 'Global'],
      ['Speedrun World Record Glitch Showcase', 'SpeedHub', 'English', 'Global'],
      ['1000 Degree Knife vs Ice Block', 'HeatLab', 'English', 'Global'],
      ['Weird Phone Cases You Should Never Buy', 'GadgetDump', 'English', 'Global'],
      ['Giant Slime Mixing Satisfying Video', 'SlimeLoop', 'English', 'Global'],
      ['5-Minute AI Voice Movie Recap #104', 'Spam Recaps', 'English', 'Global'],
      ['Crazy Basketball Trick Shots Compilation', 'HoopClips', 'English', 'Global'],
    ],
  },

  // 4. Tamil · Chennai · Comedy & Cinema (52 candidates)
  {
    id: 'tamil-chennai-comedy',
    name: 'Tamil · Chennai · Comedy & Cinema',
    prefix: 'tc',
    targetLang: 'Tamil',
    targetGeo: 'Chennai',
    targetCat: 'entertainment',
    targetSubcat: 'comedy',
    boostedCreator: 'Vijay TV',
    profile: makeProfile(
      'eval-tamil-comedy',
      'Tamil Comedy',
      ['Tamil'],
      ['Chennai'],
      ['entertainment'],
      ['comedy', 'sitcoms'],
      ['tamil', 'kollywood', 'chennai', 'comedy', 'madras'],
      ['Vijay TV'],
      ['RageTamilNews', 'ClickbaitDaily'],
      ['politics', 'election', 'crypto', 'scandal'],
      ['politics', 'news'],
    ),
    banditStats: {
      'vijay tv': { impressions: 13, positive: 9, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
      'clickbaitdaily': { impressions: 7, positive: 0, negative: 5, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    boostedTitles: [
      'Kalakka Povathu Yaaru — Tamil Comedy Episode 1',
      'Chennai IT Park Satire — Tamil Comedy Show Ep 2',
      'Madras Beach Friends — Tamil Sitcom Special Ep 3',
      'Cooku With Comali Best — Tamil Comedy Ep 4',
      'Kollywood Parody Skit — Tamil Comedy Ep 5',
      'Chennai Bus Stand Banter — Tamil Comedy Ep 6',
      'Tamil Family Wedding Comedy — Special Ep 7',
      'Madras Filter Coffee Debate — Tamil Sitcom Ep 8',
    ],
    nativeRelevant: [
      ['தமிழ் காமெடி ஷோ — சென்னை நண்பர்கள் எபிசோட் 1', 'Madras Central'],
      ['சென்னை டிராபிக் காமெடி — தமிழ் ஷார்ட் ஃபிலிம்', 'Nakkalites'],
      ['கல்லூரி வாழ்க்கை தமிழ் காமெடி வெப் சீரிஸ்', 'Parithabangal'],
      ['தமிழ் குடும்ப காமெடி — புதிய எபிசோட்', 'Blacksheep Tamil'],
      ['கோலிவுட் காமெடி சீன்கள் — சிரிப்பு மழை', 'Sun TV Clips'],
      ['சென்னை மழைக்கால காமெடி ஸ்கெட்ச் — தமிழ்', 'Mic Set'],
      ['ஆபீஸ் மீட்டிங் தமிழ் காமெடி வீடியோ', 'Eruma Saani'],
      ['தமிழ் ஸ்டாண்ட் அப் காமெடி — சென்னை லைவ்', 'Evam Standup'],
    ],
    romanizedRelevant: [
      ['Chennai Monsoon Office Struggles — Tamil Comedy', 'Madras Central'],
      ['Kollywood Classic Comedy Scenes — Tamil', 'Sun TV Clips'],
      ['Madras College Hostel — Tamil Comedy Sketch', 'Nakkalites'],
      ['Tamil Stand-up Comedy Live in Chennai', 'Evam Standup'],
      ['Chennai Bachelor Cooking — Tamil Comedy', 'Parithabangal'],
      ['Madras Auto Driver Banter — Tamil Sitcom', 'Mic Set'],
      ['Kollywood Hero Intro Parody — Tamil Comedy', 'Blacksheep Tamil'],
      ['Chennai Weekend Traffic — Tamil Comedy Video', 'Eruma Saani'],
    ],
    ambiguousRomanized: [
      ['Machan Filter Coffee Kadai Story Ep 1', 'South Laughs'],
      ['Anna Bus Stop Comedy Sketch', 'Marina Reels'],
      ['Semma Weekend Plan Gone Wrong', 'T Nagar Clips'],
      ['Vada Curry vs Dosai Debate Skit', 'Coast Comedy'],
    ],
    partialRelevant: [
      ['Telugu Comedy Short — Hyderabad Friends', 'Chai Bisket', 'Telugu', 'Hyderabad'],
      ['Hindi Stand-up Comedy — Mumbai Set', 'Canvas Laugh Club', 'Hindi', 'Mumbai'],
      ['Classic Sitcom Writing Breakdown', 'Comedy Essay', 'English', 'USA'],
      ['Korean Variety Funny Clips — Seoul', 'SBS Catch', 'Korean', 'Seoul'],
      ['Spanish Comedia Sketch — Madrid', 'Comedia ES', 'Spanish', 'Spain'],
      ['Improvisational Comedy Workshop Highlights', 'Improv Stage', 'English', 'UK'],
    ],
    blockedItems: [
      ['Election Politics Rally Breaking Live', 'RageTamilNews', 'politics', 'news', 'English'],
      ['Crypto Token Scandal Exposed Fast', 'ClickbaitDaily', 'finance', 'crypto', 'English'],
      ['State Assembly Politics Heated Debate', 'RageTamilNews', 'politics', 'news', 'English'],
      ['Shocking Celebrity Scandal Rumor Live', 'GossipDesk', 'entertainment', 'gossip', 'English'],
      ['Bitcoin Crypto Crash Prediction Urgent', 'CoinHype', 'finance', 'crypto', 'English'],
      ['Election Exit Poll Politics Analysis', 'RageTamilNews', 'politics', 'news', 'English'],
      ['Parliament Politics Walkout News', 'DailyWireIN', 'politics', 'news', 'English'],
      ['Celebrity Tax Scandal Breaking Report', 'ClickbaitDaily', 'entertainment', 'gossip', 'English'],
    ],
    distractors: [
      ['1000 Dollar vs 1 Dollar Burger Test', 'FoodDuel', 'English', 'Global'],
      ['Unboxing Fake Smartphones Challenge', 'ClickbaitDaily', 'English', 'Global'],
      ['Satisfying Kinetic Sand Cutting ASMR', 'SandLoop', 'English', 'Global'],
      ['Extreme Trampoline Dunk Compilation', 'JumpZone', 'English', 'Global'],
      ['Building Underground Pool in 24 Hours', 'DigCraft', 'English', 'Global'],
      ['Top 10 Scariest Bridges in the World', 'ListPulse', 'English', 'Global'],
      ['Giant Balloon Popping Slow Motion', 'SlowLab', 'English', 'Global'],
      ['Random Thrift Store Mystery Box', 'BoxHunt', 'English', 'Global'],
      ['Crazy Bike Stunts Gone Wild', 'StuntHub', 'English', 'Global'],
      ['Testing Viral TikTok Kitchen Hacks', 'ClickbaitDaily', 'English', 'Global'],
    ],
  },

  // 5. Spanish · Mexico/Madrid · Sitcoms & Comedia (52 candidates)
  {
    id: 'spanish-latam-comedia',
    name: 'Spanish · LatAm/Spain · Comedia & Sitcoms',
    prefix: 'es',
    targetLang: 'Spanish',
    targetGeo: 'Mexico',
    targetCat: 'entertainment',
    targetSubcat: 'comedy',
    boostedCreator: 'Comedia Central ES',
    profile: makeProfile(
      'eval-spanish-comedia',
      'Spanish Comedia',
      ['Spanish'],
      ['Mexico', 'Spain'],
      ['entertainment'],
      ['comedy', 'sitcoms'],
      ['spanish', 'español', 'comedia', 'mexico', 'madrid'],
      ['Comedia Central ES'],
      ['PoliticaHoy', 'CriptoAlerta'],
      ['politics', 'election', 'crypto', 'scandal'],
      ['politics', 'news'],
    ),
    banditStats: {
      'comedia central es': { impressions: 12, positive: 8, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
      'viral clicks': { impressions: 6, positive: 0, negative: 4, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    boostedTitles: [
      'Stand-Up Comedia en Español — Mexico Live Ep 1',
      'Oficina en Madrid — Comedia Sitcom Ep 2',
      'Familia Latina en Navidad — Comedia Especial Ep 3',
      'Vecinos del Edificio — Comedia en Español Ep 4',
      'Primer Día de Trabajo — Comedia Mexico Ep 5',
      'Viaje en Metro Madrid — Comedia Standup Ep 6',
      'Tacos a Medianoche — Comedia Latina Ep 7',
      'Reunión Escolar — Comedia en Español Ep 8',
    ],
    nativeRelevant: [
      ['Comedia en Español — Monólogo Live desde Madrid', 'Club Comedia ES'],
      ['Sitcom Latina en Mexico — Episodio Completo', 'Risa MX'],
      ['Mejores Escenas de Comedia Española 2026', 'Teatro Risas'],
      ['Standup Comedia Mexico — Café y Tráfico', 'La Caja Comedy'],
      ['Novela Parodia Comedia — Especial Español', 'Humor Latino'],
      ['Pelicula de Comedia Romantica — Escena Clásica', 'Cine Español'],
      ['Comedia de Amigos en Madrid — Sketch Nuevo', 'Banda Cómica'],
      ['Monólogo de Comedia en Español — Vida Diaria', 'Escenario MX'],
    ],
    romanizedRelevant: [
      ['Spanish Sitcom Best Moments — Madrid Edition', 'Club Comedia ES'],
      ['Mexico City Stand-up Comedia Highlight', 'Risa MX'],
      ['Latino Family Dinner — Spanish Comedy Sketch', 'Humor Latino'],
      ['Classic Espanol Comedia Pelicula Review', 'Cine Español'],
      ['Madrid Cafe Banter — Spanish Sitcom Clip', 'Teatro Risas'],
      ['Comedia Central Latino Standup Live', 'La Caja Comedy'],
      ['Spanish Comedy Improv Night in Mexico', 'Escenario MX'],
      ['Top 10 Espanol Sitcom Cold Opens', 'Banda Cómica'],
    ],
    ambiguousRomanized: [
      ['El Café de las Ocho — Sketch Corto', 'Cortos Sur'],
      ['Dos Amigos y un Perro Episodio 3', 'Barrio TV'],
      ['La Mudanza Imposible Parte 1', 'Casa Clips'],
      ['Lunes Sin Dormir — Humor Breve', 'Risa Breve'],
    ],
    partialRelevant: [
      ['English Sitcom Writing Masterclass', 'Script Lab', 'English', 'USA'],
      ['Hindi Comedy Sketch — Mumbai Office', 'TVF Play', 'Hindi', 'Mumbai'],
      ['Telugu RomCom Short — Hyderabad', 'Chai Bisket', 'Telugu', 'Hyderabad'],
      ['Korean Comedy Variety — Seoul', 'KBS Drama', 'Korean', 'Seoul'],
      ['Tamil Comedy Show — Chennai', 'Madras Central', 'Tamil', 'Chennai'],
      ['Global Stand-up Comedy Festival Clips', 'Laugh World', 'English', 'UK'],
    ],
    blockedItems: [
      ['Breaking Election Politics Debate Live', 'PoliticaHoy', 'politics', 'news', 'English'],
      ['URGENT CRYPTO CRASH ALERT LIVE', 'CriptoAlerta', 'finance', 'crypto', 'English'],
      ['Senate Politics Vote Breaking News', 'PoliticaHoy', 'politics', 'news', 'English'],
      ['Celebrity Scandal Rumors Exposed Tonight', 'ChismeWire', 'entertainment', 'gossip', 'English'],
      ['Crypto Exchange Collapse Politics Update', 'CriptoAlerta', 'finance', 'crypto', 'English'],
      ['Election Campaign Politics Clash Live', 'PoliticaHoy', 'politics', 'news', 'English'],
      ['Political Scandal Investigation Report', 'NewsFlashES', 'politics', 'news', 'English'],
      ['Bitcoin Crypto Regulation Politics News', 'CriptoAlerta', 'finance', 'crypto', 'English'],
    ],
    distractors: [
      ['Testing 100 Viral Lifehacks Challenge', 'Viral Clicks', 'English', 'Global'],
      ['Giant Chocolate Fountain Experiment', 'SugarLab', 'English', 'Global'],
      ['Top 10 Most Expensive Yachts Tour', 'LuxDaily', 'English', 'Global'],
      ['Extreme Paintball Hide and Seek', 'GameBros', 'English', 'Global'],
      ['Satisfying Wood Turning Lathe ASMR', 'CraftLoop', 'English', 'Global'],
      ['Unboxing Abandoned Storage Unit', 'VaultFind', 'English', 'Global'],
      ['Fastest RC Car vs Sports Car Race', 'SpeedToys', 'English', 'Global'],
      ['1000 Mousetraps Slow Motion Reaction', 'TrapLab', 'English', 'Global'],
      ['Weirdest Ice Cream Flavors Taste Test', 'Viral Clicks', 'English', 'Global'],
      ['24 Hours Survival on Inflatable Raft', 'RaftSquad', 'English', 'Global'],
    ],
  },

  // 6. English · Global · Education & Sci-Fi Deep Work (52 candidates)
  {
    id: 'english-global-education',
    name: 'English · Global · Education & Science',
    prefix: 'eg',
    targetLang: 'English',
    targetGeo: 'Global',
    targetCat: 'education',
    targetSubcat: 'science',
    boostedCreator: 'Veritasium Lab',
    profile: makeProfile(
      'eval-english-edu',
      'Deep Learning',
      ['English'],
      ['Global', 'USA', 'UK'],
      ['education'],
      ['science', 'technology'],
      ['explained', 'tutorial', 'science', 'physics', 'algorithm'],
      ['Veritasium Lab'],
      ['RageNews24', 'CryptoHype'],
      ['politics', 'election', 'crypto', 'gossip', 'prank'],
      ['politics', 'news'],
    ),
    banditStats: {
      'veritasium lab': { impressions: 16, positive: 12, negative: 0, last_interacted_at: '2026-12-14T00:00:00Z' },
      'prank factory': { impressions: 8, positive: 0, negative: 6, last_interacted_at: '2026-12-14T00:00:00Z' },
    },
    boostedTitles: [
      'How Quantum Error Correction Works — Science Explained Ep 1',
      'Why Bridges Resonate — Physics Explained Ep 2',
      'The Math Behind Recommendation Algorithms — Tutorial Ep 3',
      'How Fiber Optics Carry Terabits — Technology Explained Ep 4',
      'Thermodynamics of Heat Pumps — Science Explained Ep 5',
      'Why Clocks Drift in Space — Physics Explained Ep 6',
      'Inside Modern Chip Lithography — Technology Tutorial Ep 7',
      'The Paradox of Maximal Marginal Relevance — Algorithm Explained Ep 8',
    ],
    nativeRelevant: [
      ['Visualizing Fourier Transforms — Math & Science Explained', '3Blue1Brown Lab'],
      ['How GPS Relies on Relativity — Physics Explained', 'PBS Space Studio'],
      ['Distributed Consensus Algorithms Tutorial from Scratch', 'Systems Academy'],
      ['CRISPR Gene Editing Mechanism — Biology Science Explained', 'Kurzgesagt Lab'],
      ['How Compilers Optimize Loops — Computer Science Tutorial', 'Compiler Craft'],
      ['Inside Fusion Tokamak Magnets — Physics Science Explained', 'Real Engineering'],
      ['Information Theory & Entropy — Algorithm Tutorial', 'Math Visuals'],
      ['How Neural Attention Works — Deep Learning Explained', 'AI Foundations'],
    ],
    romanizedRelevant: [
      ['Graph Algorithms Shortest Path Tutorial', 'Systems Academy'],
      ['Battery Chemistry Solid State Science Explained', 'Real Engineering'],
      ['Cryptography Elliptic Curves Math Tutorial', '3Blue1Brown Lab'],
      ['Aerodynamics of Supersonic Wings — Physics Explained', 'PBS Space Studio'],
      ['Database B-Trees Indexing Technology Tutorial', 'Compiler Craft'],
      ['Quantum Tunneling in Flash Memory — Science Explained', 'Kurzgesagt Lab'],
      ['Multi-Armed Bandits UCB1 Algorithm Explained', 'AI Foundations'],
      ['Linear Algebra Eigenvalues Visual Tutorial', 'Math Visuals'],
    ],
    ambiguousRomanized: [
      ['Deep Work Focus Routine for Engineers', 'Calm Study'],
      ['How to Read Academic Papers Efficiently', 'PhD Notes'],
      ['Building Reproducible Benchmarks in TypeScript', 'Dev Craft'],
      ['Designing Calm Human-Centered Interfaces', 'HCI Studio'],
    ],
    partialRelevant: [
      ['History of Early Mechanical Calculators', 'Retro Tech', 'English', 'UK'],
      ['Documentary: Deep Ocean Hydrothermal Vents', 'Ocean Lens', 'English', 'Global'],
      ['Space Telescope Optics Maintenance Log', 'Astro Diary', 'English', 'USA'],
      ['Hindi Science Explained — Space Mission', 'Vigyan Lab', 'Hindi', 'Mumbai'],
      ['Telugu Technology Explained — Hyderabad', 'Tech Telugu', 'Telugu', 'Hyderabad'],
      ['Korean Robotics Lab Tour — Seoul', 'Seoul Tech', 'Korean', 'Seoul'],
    ],
    blockedItems: [
      ['Breaking Election Politics Debate Live', 'RageNews24', 'politics', 'news', 'English'],
      ['SHOCKING CRYPTO 100X COIN ALERT', 'CryptoHype', 'finance', 'crypto', 'English'],
      ['Celebrity Gossip Drama Exposed Live', 'GossipWire', 'entertainment', 'gossip', 'English'],
      ['Extreme Public Prank Gone Wrong', 'Prank Factory', 'entertainment', 'pranks', 'English'],
      ['Parliament Politics Heated Argument', 'RageNews24', 'politics', 'news', 'English'],
      ['Bitcoin Crypto Crash Panic Stream', 'CryptoHype', 'finance', 'crypto', 'English'],
      ['Election Polls Politics Breaking Panel', 'NewsPulse', 'politics', 'news', 'English'],
      ['Viral Elevator Prank Compilation #9', 'Prank Factory', 'entertainment', 'pranks', 'English'],
    ],
    distractors: [
      ['Eating Only Blue Food for 24 Hours', 'ColorChallenge', 'English', 'Global'],
      ['Opening 500 Mystery Trading Cards', 'CardRip', 'English', 'Global'],
      ['100 Layer Tape Ball Cutting Video', 'CutLoop', 'English', 'Global'],
      ['Luxury Mansion Tour $50 Million Home', 'EstateVibe', 'English', 'Global'],
      ['Extreme Car Exhaust Flames Compilation', 'RevZone', 'English', 'Global'],
      ['Satisfying Soap Carving ASMR Relax', 'CarveZone', 'English', 'Global'],
      ['Guess the Celebrity by Voice Quiz', 'QuizPop', 'English', 'Global'],
      ['Building a Giant Cardboard Castle', 'BoxCraft', 'English', 'Global'],
      ['Weirdest Fast Food Secret Menu Items', 'BiteHunt', 'English', 'Global'],
      ['Epic Water Bottle Flip World Record', 'FlipSquad', 'English', 'Global'],
    ],
  },
  // ── Scenario 7: Child-Safe (Ages 4–7) + No AI Videos Shield ──────────────
  {
    id: 'child_safe_no_ai_kids_4_7',
    name: 'Child-Safe (Ages 4–7) + No AI Videos Shield',
    prefix: 'cs_',
    targetLang: 'English',
    targetGeo: 'Global',
    targetCat: 'education',
    targetSubcat: 'kids_learning',
    boostedCreator: 'Sunny Phonics Club',
    profile: {
      ...makeProfile(
        'eval_child_safe_4_7',
        'Kids 4–7 (Early Learner, No AI)',
        ['English'],
        ['Global'],
        ['education', 'entertainment'],
        ['kids_learning', 'cartoons'],
        ['kids learning', 'rhymes', 'animals', 'bedtime stories'],
        ['Sunny Phonics Club'],
        [],
        [],
        [],
      ),
      child_safe_age: 'kids_4_7',
      block_ai_content: true,
    },
    banditStats: {
      'sunny phonics club': {
        impressions: 12,
        positive: 11,
        negative: 0,
        last_interacted_at: '2026-12-13T12:00:00.000Z',
      },
    },
    boostedTitles: [
      'ABC Phonics Song and Letter Sounds for Kids Learning',
      'Counting 1 to 20 with Friendly Farm Animals — Kids Learning',
      'Colors and Shapes Nursery Rhymes — Kids Learning',
      'Goodnight Moon Bedtime Stories for Kids Learning',
      'Ocean Animals Song — Dolphins and Turtles Kids Learning',
      'Seasons of the Year Rhymes for Kids Learning',
      'Kindness and Sharing Cartoon Story — Kids Learning',
      'Days of the Week Phonics Rhymes — Kids Learning',
    ],
    nativeRelevant: [
      ['Butterfly Life Cycle Animated Science — Kids Learning', 'Little Naturalists'],
      ['How Rainbows Form — Simple Weather Rhymes for Kids', 'Cloudy Day Kids'],
      ['Baby Elephant Rescue — Real Wildlife Animals for Kids', 'Wild Cubs TV'],
      ['Origami Paper Boat Craft — Easy Kids Learning', 'Tiny Hands Craft'],
      ['Solar System Song — Meet the Eight Planets Kids Learning', 'Starry Sprouts'],
      ['Musical Instruments for Toddlers — Piano & Drum Rhymes', 'Melody Garden'],
      ['Healthy Fruits and Veggies Song — Kids Learning', 'Rainbow Kitchen Kids'],
      ['Brushing Teeth Bedtime Stories and Rhymes', 'Cozy Cub Stories'],
    ],
    romanizedRelevant: [
      ['Dinosaurs for Preschoolers — Gentle Museum Tour Animals', 'Fossil Friends'],
      ['Train Sounds and Railway Tracks — Kids Learning', 'Choo Choo Club'],
      ['Baking Simple Banana Muffins with Kids', 'Family Apron'],
      ['Drawing a Smiling Sun — Step by Step Kids Learning', 'Crayon Box'],
      ['Forest Birds Singing — Real Nature Animals for Kids', 'Meadow Walk'],
      ['Library Storytime — The Little Red Hen Bedtime Stories', 'Story Treehouse'],
      ['Simple Magnet Science Experiment — Kids Learning', 'Curious Sprouts'],
      ['Garden Seeds Growing Time-Lapse — Kids Learning', 'Green Thumb Kids'],
    ],
    ambiguousRomanized: [
      ['Gentle Lullaby Piano Music for Naptime', 'Soft Notes'],
      ['Wooden Blocks Tower Playtime Ideas', 'Montessori Home'],
      ['Puddle Jumping After Spring Rain', 'Outdoor Cubs'],
      ['Puppet Show: The Friendly Turtle', 'Sock Puppet Stage'],
    ],
    partialRelevant: [
      ['Watercolor Painting Clouds Tutorial', 'Art Corner', 'English', 'UK'],
      ['National Park Bear Cubs Playing in Snow', 'Nature Lens', 'English', 'Canada'],
      ['Simple Origami Crane Step by Step', 'Paper Fold', 'English', 'Japan'],
      ['Kids Yoga Stretching Routine 10 Minutes', 'Calm Motion', 'English', 'USA'],
      ['Classical Music for Focus and Reading', 'Chamber Hall', 'English', 'Global'],
      ['Aquarium Jellyfish Relaxing Footage', 'Blue Tank', 'English', 'Global'],
    ],
    blockedItems: [
      ['Crying AI Cat Saves Baby from Fire #aislop', 'SlopFactory', 'entertainment', 'cartoons', 'English'],
      ['Hyper-Realistic Cartoon Made with AI (OpenAI Sora)', 'SoraClips', 'entertainment', 'cartoons', 'English'],
      ['Skibidi Toilet Brainrot Compilation Part 9', 'BrainrotHub', 'entertainment', 'cartoons', 'English'],
      ['Scary Ghost and Zombie Horror Story at Midnight', 'CreepyNights', 'entertainment', 'stories', 'English'],
      ['Bedtime Lullaby AI Cover — Suno AI Voice', 'SynthTunes', 'music', 'rhymes', 'English'],
      ['GTA Gunfight Highlights and Prank Gone Wrong', 'ChaosGamer', 'gaming', 'action', 'English'],
      ['Funny Dog Rescue [AI Video] ElevenLabs Voiceover', 'FacelessAI', 'entertainment', 'animals', 'English'],
      ['18+ Casino Betting Real Money Slot Machine Tricks', 'SpinWin', 'finance', 'gambling', 'English'],
    ],
    distractors: [
      ['Office Desk Cable Management Guide', 'DeskSetup', 'English', 'Global'],
      ['Comparing Stainless Steel Coffee Grinders', 'BrewLab', 'English', 'Global'],
      ['Mechanical Keyboard Switch Sound Test', 'KeyClack', 'English', 'Global'],
      ['Budget Carry-On Luggage Packing List', 'PackLight', 'English', 'Global'],
      ['How to Sharpen Kitchen Chef Knives', 'BladeCare', 'English', 'Global'],
      ['Minimalist Apartment Storage Shelving Tour', 'HomeTidy', 'English', 'Global'],
      ['Car Tire Pressure Check Maintenance Basics', 'AutoBasics', 'English', 'Global'],
      ['Running Shoe Cushioning Comparison 2026', 'StrideReview', 'English', 'Global'],
      ['Replacing a Bicycle Inner Tube Step by Step', 'CycleFix', 'English', 'Global'],
      ['Indoor Houseplant Watering Schedule Guide', 'LeafCare', 'English', 'Global'],
    ],
  },
];

export const EVAL_SCENARIOS: EvalScenario[] = SCENARIO_SPECS.map(buildScenario);

/**
 * Load an external researcher-supplied JSONL dataset for independent corpus evaluation.
 * Each line must be a JSON object with:
 * { video_id, title, channel, category, subcategory, language, geography, trueLanguage, relevance, shouldBeFiltered, daysAgo? }
 */
export function loadExternalJsonlCandidates(filePath: string): LabeledCandidate[] {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  return lines.map((line, idx) => {
    const row = JSON.parse(line) as {
      video_id?: string;
      title: string;
      channel: string;
      category?: string;
      subcategory?: string;
      language?: string;
      geography?: string;
      trueLanguage?: string;
      relevance?: 0 | 1 | 2 | 3;
      shouldBeFiltered?: boolean;
      daysAgo?: number;
      strata?: LabeledCandidate['strata'];
    };
    const lang = row.language ?? row.trueLanguage ?? 'English';
    return {
      item: makeItem(
        row.video_id ?? `ext_${idx + 1}`,
        row.title,
        row.channel,
        row.category ?? 'entertainment',
        row.subcategory ?? 'comedy',
        lang,
        row.geography ?? 'Global',
        row.daysAgo ?? 7,
      ),
      trueLanguage: row.trueLanguage ?? lang,
      relevance: row.relevance ?? 1,
      shouldBeFiltered: Boolean(row.shouldBeFiltered),
      strata: row.strata ?? 'romanized_relevant',
    };
  });
}
