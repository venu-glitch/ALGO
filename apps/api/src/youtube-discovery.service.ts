import { Injectable } from '@nestjs/common';
import type { PreferenceProfile } from '@algo/shared';
import type { CatalogEntry } from './catalog.data';

const GENRE_SEARCH_TERMS: Record<string, string> = {
  comedy: 'standup comedy funny',
  drama: 'drama short film web series',
  romcoms: 'romcom romantic comedy',
  sitcoms: 'sitcom comedy episodes',
  learning: 'science coding tutorial',
  technology: 'tech software engineering',
  travel: 'travel vlog documentary',
  music: 'music live performance',
  motivation: 'motivation productivity',
  spiritual: 'meditation calm mindfulness',
  entertainment: 'comedy entertainment',
};

const LANGUAGE_TO_ISO: Record<string, string> = {
  english: 'en',
  telugu: 'te',
  hindi: 'hi',
  tamil: 'ta',
  malayalam: 'ml',
  kannada: 'kn',
  korean: 'ko',
  spanish: 'es',
  japanese: 'ja',
};

const PLACE_TO_REGION: Record<string, string> = {
  india: 'IN',
  hyderabad: 'IN',
  mumbai: 'IN',
  chennai: 'IN',
  bengaluru: 'IN',
  usa: 'US',
  uk: 'GB',
  canada: 'CA',
  'south korea': 'KR',
  japan: 'JP',
};

interface CacheBucket {
  expiresAt: number;
  source: 'youtube_api' | 'youtube_live';
  entries: CatalogEntry[];
}

@Injectable()
export class YouTubeDiscoveryService {
  private readonly cache = new Map<string, CacheBucket>();
  private readonly ttlMs = 5 * 60_000;

  buildQuery(profile: PreferenceProfile): {
    query: string;
    primaryBucket: string;
    language: string;
    place: string;
    isoLang?: string;
    regionCode?: string;
  } {
    const weighted = Object.entries(profile.weights || {})
      .filter(([, w]) => typeof w === 'number' && w > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k);

    const subcats = profile.include_rules?.subcategories || [];
    const cats =
      weighted.length > 0
        ? weighted
        : subcats.length > 0
          ? subcats
          : profile.include_rules?.categories || [];

    const primaryBucket = cats[0]?.toLowerCase() || 'comedy';
    const genreTerms =
      cats.length > 0
        ? cats
            .slice(0, 2)
            .map((c) => GENRE_SEARCH_TERMS[c.toLowerCase()] || c.replace(/_/g, ' '))
            .join(' ')
        : profile.name;

    const rawLang = profile.languages?.[0]?.trim() || '';
    const language =
      rawLang.toLowerCase() === 'any'
        ? ''
        : rawLang.toLowerCase() === 'en'
          ? 'English'
          : rawLang;

    const rawPlace = profile.geography?.[0]?.trim() || '';
    const place = rawPlace.toLowerCase() === 'global' ? '' : rawPlace;

    const query = [language, place, genreTerms].filter(Boolean).join(' ').trim();
    const isoLang = language ? LANGUAGE_TO_ISO[language.toLowerCase()] : undefined;
    const regionCode = place ? PLACE_TO_REGION[place.toLowerCase()] : undefined;

    return {
      query,
      primaryBucket,
      language: language || 'English',
      place: place || 'Global',
      isoLang,
      regionCode,
    };
  }

  async fetchLiveVideos(
    profile: PreferenceProfile,
    limit = 16,
  ): Promise<{ source: 'youtube_api' | 'youtube_live'; entries: CatalogEntry[]; query: string } | null> {
    if (process.env.ALGO_TEST_MODE === '1') return null;

    const meta = this.buildQuery(profile);
    const cacheKey = `${meta.query.toLowerCase()}::${limit}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { source: cached.source, entries: cached.entries, query: meta.query };
    }

    // Tier 1: Official YouTube Data API v3
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (apiKey) {
      try {
        const params = new URLSearchParams({
          part: 'snippet',
          type: 'video',
          videoEmbeddable: 'true',
          safeSearch: 'moderate',
          maxResults: String(Math.min(25, Math.max(limit, 12))),
          q: meta.query,
          key: apiKey,
        });
        if (meta.isoLang) params.set('relevanceLanguage', meta.isoLang);
        if (meta.regionCode) params.set('regionCode', meta.regionCode);

        const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            items?: Array<{
              id?: { videoId?: string };
              snippet?: { title?: string; channelTitle?: string; publishedAt?: string };
            }>;
          };
          const entries: CatalogEntry[] = [];
          const seen = new Set<string>();
          for (const item of json.items || []) {
            const vid = item.id?.videoId;
            const title = item.snippet?.title;
            if (!vid || !title || seen.has(vid)) continue;
            seen.add(vid);
            entries.push({
              video_id: vid,
              title: decodeHtmlEntities(title),
              channel: item.snippet?.channelTitle || 'YouTube',
              category: 'entertainment',
              subcategory: meta.primaryBucket,
              language: meta.language,
              geography: meta.place,
              duration: 'YouTube',
              published_at: item.snippet?.publishedAt || new Date().toISOString(),
            });
          }
          if (entries.length > 0) {
            this.cache.set(cacheKey, {
              expiresAt: Date.now() + this.ttlMs,
              source: 'youtube_api',
              entries,
            });
            return { source: 'youtube_api', entries, query: meta.query };
          }
        }
      } catch {
        // fall through to live public search
      }
    }

    // Tier 2: Live public YouTube search (no API key required)
    try {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(meta.query)}&hl=en`;
      const res = await fetch(searchUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const html = await res.text();
      const entries = parseYouTubeInitialData(html, meta.primaryBucket, meta.language, meta.place, limit);
      if (entries.length > 0) {
        this.cache.set(cacheKey, {
          expiresAt: Date.now() + this.ttlMs,
          source: 'youtube_live',
          entries,
        });
        return { source: 'youtube_live', entries, query: meta.query };
      }
    } catch {
      return null;
    }

    return null;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function parseYouTubeInitialData(
  html: string,
  subcategory: string,
  language: string,
  place: string,
  limit: number,
): CatalogEntry[] {
  const marker = 'var ytInitialData = ';
  const start = html.indexOf(marker);
  if (start === -1) return [];
  const jsonStart = start + marker.length;
  const end = html.indexOf(';</script>', jsonStart);
  if (end === -1) return [];

  let data: unknown;
  try {
    data = JSON.parse(html.slice(jsonStart, end));
  } catch {
    return [];
  }

  const results: CatalogEntry[] = [];
  const seen = new Set<string>();

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object' || results.length >= limit) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item);
        if (results.length >= limit) return;
      }
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
      const vr = obj.videoRenderer as Record<string, unknown>;
      const videoId = typeof vr.videoId === 'string' ? vr.videoId : null;
      const titleRuns = (vr.title as { runs?: Array<{ text?: string }> } | undefined)?.runs;
      const title = titleRuns?.map((r) => r.text || '').join('').trim();
      const ownerRuns = (vr.ownerText as { runs?: Array<{ text?: string }> } | undefined)?.runs;
      const channel = ownerRuns?.[0]?.text?.trim() || 'YouTube';
      const duration =
        (vr.lengthText as { simpleText?: string } | undefined)?.simpleText || 'Video';

      if (videoId && title && !seen.has(videoId)) {
        seen.add(videoId);
        results.push({
          video_id: videoId,
          title,
          channel,
          category: 'entertainment',
          subcategory,
          language,
          geography: place,
          duration,
          published_at: new Date().toISOString(),
        });
      }
      return;
    }
    for (const val of Object.values(obj)) {
      walk(val);
      if (results.length >= limit) return;
    }
  };

  walk(data);
  return results;
}
