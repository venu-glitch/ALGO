import { CHILD_SAFE_TIER_META, evaluateCardMetadata, rankDiscoveryFeed } from '@algo/preferences';
import type { BanditStat, DiscoveryItem, PreferenceProfile } from '@algo/shared';

interface RawYouTubeVideo {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  publishedText: string;
  thumbnailUrl: string;
}

const feedCache = new Map<string, { items: DiscoveryItem[]; fetchedAt: number }>();
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

/**
 * Builds clean, Netflix-style multi-genre + language + region search queries
 * so changing Language, Region, or Genres immediately reshapes the YouTube Home feed.
 */
export function buildQueriesForProfile(profile: PreferenceProfile): string[] {
  const lang = (profile.languages || []).find((l) => l && l !== 'Any') || '';
  const place = (profile.geography || []).find((g) => g && g !== 'Global') || '';
  const childTier =
    profile.child_safe_age && profile.child_safe_age !== 'off'
      ? CHILD_SAFE_TIER_META[profile.child_safe_age]
      : null;

  // Under strict Child-Safe tiers (4-7, 8-12), isolate discovery strictly to age-safe keywords
  // so an adult profile's genres (e.g. standup/comedy movie scenes) never leak into kids search queries.
  const isStrictKidsTier =
    profile.child_safe_age === 'kids_4_7' || profile.child_safe_age === 'kids_8_12';
  const genres = Array.from(
    new Set(
      isStrictKidsTier && childTier
        ? [...childTier.discoveryBoostKeywords]
        : [
            ...(childTier ? childTier.discoveryBoostKeywords : []),
            ...(profile.include_rules?.subcategories || []),
            ...(profile.include_rules?.keywords || []),
          ],
    ),
  )
    .map((g) => g.replace(/_/g, ' ').trim())
    .filter(Boolean);

  const primaryGenres = genres.length > 0 ? genres.slice(0, 3) : [profile.name || 'entertainment'];
  const ageQualifier =
    profile.child_safe_age === 'kids_4_7'
      ? 'for kids'
      : profile.child_safe_age === 'kids_8_12'
        ? 'kids educational'
        : profile.child_safe_age === 'teen_13_16'
          ? 'clean'
          : '';
  const queries: string[] = [];

  // Primary query combining language + region + top genres (+ age qualifier when Child-Safe is active)
  const combined = [lang, place, primaryGenres.slice(0, 2).join(' '), ageQualifier]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (combined) queries.push(combined);

  // Secondary query for diversity across additional selected genres
  if (primaryGenres.length >= 2) {
    const second = [lang, place, primaryGenres[1], ageQualifier || 'best']
      .filter(Boolean)
      .join(' ')
      .trim();
    if (second && !queries.includes(second)) queries.push(second);
  }
  if (primaryGenres.length >= 3) {
    const third = [lang, primaryGenres[2], place, ageQualifier].filter(Boolean).join(' ').trim();
    if (third && !queries.includes(third)) queries.push(third);
  }

  return queries.length > 0 ? queries : ['best standup comedy'];
}

/**
 * Extracts videoRenderer objects from YouTube's ytInitialData HTML payload.
 * Pure function — independently unit-tested.
 */
export function parseYouTubeSearchHtml(html: string, maxItems = 18): RawYouTubeVideo[] {
  const results: RawYouTubeVideo[] = [];
  const seen = new Set<string>();

  const marker = 'var ytInitialData = ';
  const altMarker = 'window["ytInitialData"] = ';
  let start = html.indexOf(marker);
  let offset = marker.length;
  if (start === -1) {
    start = html.indexOf(altMarker);
    offset = altMarker.length;
  }
  if (start === -1) return results;

  const jsonStart = start + offset;
  const endScript = html.indexOf(';</script>', jsonStart);
  if (endScript === -1) return results;

  try {
    const root = JSON.parse(html.slice(jsonStart, endScript)) as unknown;
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object' || results.length >= maxItems) return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const obj = node as Record<string, unknown>;
      if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
        const vr = obj.videoRenderer as Record<string, unknown>;
        const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
        if (videoId && !seen.has(videoId)) {
          seen.add(videoId);
          const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
          const title =
            titleObj?.runs?.map((r) => r.text || '').join('') || titleObj?.simpleText || '';
          const ownerObj = (vr.ownerText || vr.longBylineText) as
            | { runs?: Array<{ text?: string }> }
            | undefined;
          const channel = ownerObj?.runs?.map((r) => r.text || '').join('') || 'YouTube Creator';
          const lenObj = vr.lengthText as { simpleText?: string } | undefined;
          const duration = lenObj?.simpleText || '';
          const pubObj = vr.publishedTimeText as { simpleText?: string } | undefined;
          const publishedText = pubObj?.simpleText || '';
          const thumbObj = vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
          const thumbs = thumbObj?.thumbnails || [];
          const thumbnailUrl =
            thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

          if (title) {
            results.push({
              videoId,
              title,
              channel,
              duration,
              publishedText,
              thumbnailUrl,
            });
          }
        }
        return;
      }
      for (const val of Object.values(obj)) {
        if (val && typeof val === 'object') walk(val);
      }
    };
    walk(root);
  } catch {
    return results;
  }

  return results;
}

/**
 * Fetches live YouTube candidates silently in the extension background worker
 * and ranks them locally with ALGO's Hybrid + MMR + UCB1 engine.
 */
export async function fetchAndRankLiveYouTubeFeed(
  profile: PreferenceProfile,
  opts: {
    exploreRatio?: number;
    limit?: number;
    banditStats?: Record<string, BanditStat>;
    forceRefresh?: boolean;
  } = {},
): Promise<DiscoveryItem[]> {
  const limit = opts.limit ?? 16;
  const exploreRatio = opts.exploreRatio ?? 0.2;
  const queries = buildQueriesForProfile(profile);
  const cacheKey = `${profile.profile_id}|${queries.join('||')}|${exploreRatio}|${profile.child_safe_age || 'off'}|${profile.block_ai_content ? 'noai' : 'ai'}|${(profile.exclude_rules?.categories || []).join(',')}|${(profile.exclude_rules?.keywords || []).join(',')}`;

  if (!opts.forceRefresh) {
    const cached = feedCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.items;
    }
  }

  const allRaw: RawYouTubeVideo[] = [];
  const seenIds = new Set<string>();

  for (const q of queries.slice(0, 2)) {
    try {
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        credentials: 'omit',
        headers: { 'Accept-Language': 'en-US,en;q=0.9' },
      });
      if (!res.ok) continue;
      const html = await res.text();
      const parsed = parseYouTubeSearchHtml(html, 16);
      for (const v of parsed) {
        if (!seenIds.has(v.videoId)) {
          seenIds.add(v.videoId);
          allRaw.push(v);
        }
      }
    } catch {
      // keep going if one query fails
    }
  }

  if (allRaw.length === 0) return [];

  const langHint = (profile.languages || [])[0] || 'English';
  const placeHint = (profile.geography || [])[0] || 'Global';

  const evaluated: DiscoveryItem[] = [];
  for (const v of allRaw) {
    const { classification, evaluation } = evaluateCardMetadata(profile, {
      title: v.title,
      channel: v.channel,
      language: langHint,
      geography: placeHint,
    });
    if (evaluation.decision === 'filter') continue;

    evaluated.push({
      video_id: v.videoId,
      title: v.title,
      channel: v.channel,
      category: classification.topics[0] || 'entertainment',
      subcategory: classification.subtopics[0] || profile.name.toLowerCase(),
      language: classification.language?.value || langHint,
      geography: classification.geography?.value || placeHint,
      duration: v.duration || 'HD',
      thumbnail_url: v.thumbnailUrl,
      embed_url: `https://www.youtube.com/embed/${v.videoId}`,
      watch_url: `https://www.youtube.com/watch?v=${v.videoId}`,
      published_at: v.publishedText || new Date().toISOString(),
      source: 'youtube_live',
      evaluation,
    });
  }

  const ranked = rankDiscoveryFeed(evaluated, profile, {
    exploreRatio,
    limit,
    creatorBanditStats: opts.banditStats || {},
  });

  feedCache.set(cacheKey, { items: ranked, fetchedAt: Date.now() });
  return ranked;
}
