import { evaluateCardMetadata } from '@algo/preferences';
import type { ActivePreference, PreferenceProfile } from '@algo/shared';

type SocialPlatform = 'instagram' | 'facebook' | 'tiktok';

export interface PlatformToggleMap {
  youtube: boolean;
  instagram: boolean;
  facebook: boolean;
  tiktok: boolean;
}

interface ExtractedPost {
  title: string;
  channel: string;
  tags: string[];
  isSuggested: boolean;
}

const DEFAULT_PLATFORMS: PlatformToggleMap = {
  youtube: true,
  instagram: true,
  facebook: true,
  tiktok: true,
};

function detectPlatform(): SocialPlatform | null {
  const host = window.location.hostname.toLowerCase();
  if (host.includes('instagram.com')) return 'instagram';
  if (host.includes('facebook.com')) return 'facebook';
  if (host.includes('tiktok.com')) return 'tiktok';
  return null;
}

const PLATFORM = detectPlatform();
const PLATFORM_LABEL: Record<SocialPlatform, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
};

let currentProfile: PreferenceProfile | null = null;
let currentState: ActivePreference | null = null;
let filterMode: 'hide' | 'dim' = 'hide';
let strictDetox = false;
let enabledPlatforms: PlatformToggleMap = { ...DEFAULT_PLATFORMS };
let apiBase = 'https://algo--u6uudcs2.preview.devinapps.com';
let hiddenCount = 0;
let scannedCount = 0;
let lastTikTokSkipAt = 0;
let lastReelSkipAt = 0;

function isInstagramReelsRoute(): boolean {
  if (PLATFORM !== 'instagram') return false;
  const path = window.location.pathname.toLowerCase();
  return path.startsWith('/reels') || path.startsWith('/reel/');
}

const IG_RESERVED_PATHS = new Set([
  'reels',
  'reel',
  'explore',
  'direct',
  'accounts',
  'p',
  'stories',
  'audio',
  'about',
  'legal',
  'developer',
  'locations',
]);

function extractIgUsernameFromAnchor(a: Element): string {
  const href = (a.getAttribute('href') || '').trim();
  if (!href.startsWith('/')) return '';
  const seg = href.split('/').filter(Boolean)[0] || '';
  if (!seg || IG_RESERVED_PATHS.has(seg.toLowerCase())) return '';
  const text = (a.textContent || '').trim().replace(/^@/, '');
  if (text && text.length <= 40 && !text.includes(' ')) return text;
  return seg;
}

function findInstagramReelContainers(): HTMLElement[] {
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'));
  const containers: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  for (const video of videos) {
    // Skip videos already inside a standard feed <article>
    if (video.closest('article')) continue;

    // Walk up to find the Reel item container that holds both the video and its caption/creator controls
    let node: HTMLElement | null = video.parentElement;
    let best: HTMLElement | null = null;
    for (let depth = 0; depth < 12 && node; depth += 1) {
      if (node.tagName === 'MAIN' || node.tagName === 'BODY' || node.tagName === 'HTML') break;
      const rect = node.getBoundingClientRect();
      // A Reel slide container is roughly viewport height or tall enough to hold the player + overlay
      const hasLinks = node.querySelector('a[href^="/"]') !== null;
      const hasButtons = node.querySelectorAll('button, div[role="button"]').length >= 2;
      if (hasLinks && hasButtons && rect.height >= 260 && rect.height <= window.innerHeight * 1.4) {
        best = node;
      }
      // Stop if this node contains multiple distinct videos (it's the outer scroll wrapper)
      if (node.querySelectorAll('video').length > 1) break;
      node = node.parentElement;
    }

    const target = best || video.parentElement;
    if (target && !seen.has(target)) {
      seen.add(target);
      target.dataset.algoReel = '1';
      containers.push(target);
    }
  }

  return containers;
}

function findFacebookVideoContainers(): HTMLElement[] {
  const anchors = Array.from(
    document.querySelectorAll<HTMLElement>(
      'a[href*="/videos/"], a[href*="/watch/?v="], a[href*="/reel/"], video',
    ),
  );
  const containers: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  for (const el of anchors) {
    if (el.closest('div[role="article"], div[data-pagelet^="FeedUnit"]')) continue;
    let node: HTMLElement | null = el.parentElement;
    let best: HTMLElement | null = null;
    for (let depth = 0; depth < 8 && node; depth += 1) {
      if (node.tagName === 'MAIN' || node.tagName === 'BODY' || node.tagName === 'HTML') break;
      const rect = node.getBoundingClientRect();
      const textLen = (node.textContent || '').trim().length;
      const videoLinkCount = node.querySelectorAll('a[href*="/videos/"], a[href*="/watch/?v="]').length;
      if (
        rect.width >= 180 &&
        rect.height >= 140 &&
        rect.height <= window.innerHeight * 1.1 &&
        textLen >= 8 &&
        videoLinkCount <= 3
      ) {
        best = node;
      }
      if (videoLinkCount > 3) break;
      node = node.parentElement;
    }
    if (best && !seen.has(best)) {
      seen.add(best);
      containers.push(best);
    }
  }
  return containers;
}

function findTikTokVideoContainers(): HTMLElement[] {
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'));
  const containers: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  for (const video of videos) {
    let node: HTMLElement | null = video.parentElement;
    let best: HTMLElement | null = null;
    for (let depth = 0; depth < 10 && node; depth += 1) {
      if (node.tagName === 'MAIN' || node.tagName === 'BODY' || node.tagName === 'HTML') break;
      const rect = node.getBoundingClientRect();
      if (rect.height >= 240 && rect.height <= window.innerHeight * 1.3) {
        best = node;
      }
      if (node.querySelectorAll('video').length > 1) break;
      node = node.parentElement;
    }
    const target = best || video.parentElement;
    if (target && !seen.has(target)) {
      seen.add(target);
      containers.push(target);
    }
  }
  return containers;
}

function collectCards(platform: SocialPlatform): HTMLElement[] {
  const standard = Array.from(document.querySelectorAll<HTMLElement>(getCardSelectors(platform)));
  if (platform === 'instagram') {
    const reels = findInstagramReelContainers();
    if (reels.length === 0) return standard;
    const merged = new Set<HTMLElement>(standard);
    reels.forEach((r) => merged.add(r));
    return Array.from(merged);
  }
  if (platform === 'facebook') {
    const fbVideos = findFacebookVideoContainers();
    if (fbVideos.length === 0) return standard;
    const merged = new Set<HTMLElement>(standard);
    fbVideos.forEach((c) => merged.add(c));
    return Array.from(merged);
  }
  if (platform === 'tiktok' && standard.length === 0) {
    return findTikTokVideoContainers();
  }
  return standard;
}

function isPlatformEnabled(): boolean {
  if (!PLATFORM) return false;
  return enabledPlatforms[PLATFORM] !== false;
}

function extractHashtags(text: string): string[] {
  const matches = text.match(/#[\p{L}\p{N}_]+/gu) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 12);
}

function getCardSelectors(platform: SocialPlatform): string {
  switch (platform) {
    case 'instagram':
      return 'article, div[role="presentation"] article';
    case 'facebook':
      return 'div[role="article"], div[data-pagelet^="FeedUnit"]';
    case 'tiktok':
      return [
        'div[data-e2e="recommend-list-item-container"]',
        'article[data-e2e="recommend-list-item-container"]',
        'div[data-e2e="search_top-item"]',
        'div[data-e2e="explore-item"]',
        'div[class*="DivItemContainer"]',
      ].join(', ');
  }
}

function extractPostMetadata(card: HTMLElement, platform: SocialPlatform): ExtractedPost | null {
  if (platform === 'instagram') {
    let channel = '';
    const headerLink = card.querySelector('header a[href^="/"]');
    if (headerLink) {
      channel = extractIgUsernameFromAnchor(headerLink);
    }
    if (!channel) {
      const links = Array.from(card.querySelectorAll('a[href^="/"]'));
      for (const link of links) {
        const u = extractIgUsernameFromAnchor(link);
        if (u) {
          channel = u;
          break;
        }
      }
    }

    const textParts: string[] = [];
    card.querySelectorAll('h1, span[dir="auto"], div[dir="auto"], li span').forEach((el) => {
      if (el.closest('.algo-social-actions') || el.closest('.algo-social-overlay')) return;
      const t = (el.textContent || '').trim();
      if (t.length >= 3 && t.length <= 400 && !textParts.includes(t)) {
        textParts.push(t);
      }
    });
    card.querySelectorAll('img[alt]').forEach((img) => {
      const alt = (img.getAttribute('alt') || '').trim();
      if (alt.length >= 12 && !alt.toLowerCase().includes('profile picture')) {
        textParts.push(alt);
      }
    });

    const fullText = textParts.slice(0, 12).join(' ').trim();
    if (!fullText && !channel) return null;

    const rawCardText = (card.textContent || '').toLowerCase();
    const isSuggested =
      rawCardText.includes('suggested for you') ||
      rawCardText.includes('because you watched') ||
      rawCardText.includes('sponsored');

    return {
      title: (fullText || channel).slice(0, 500),
      channel,
      tags: extractHashtags(fullText),
      isSuggested,
    };
  }

  if (platform === 'facebook') {
    const creatorEl =
      card.querySelector('h2 a, h3 a, h4 a, strong a') ||
      card.querySelector('a[role="link"] strong');
    const channel = (creatorEl?.textContent || '').trim();

    const textParts: string[] = [];
    card
      .querySelectorAll('[data-ad-preview="message"], div[dir="auto"], span[dir="auto"]')
      .forEach((el) => {
        const t = (el.textContent || '').trim();
        if (t.length >= 6 && t.length <= 500 && !textParts.includes(t)) {
          textParts.push(t);
        }
      });

    const fullText = textParts.slice(0, 6).join(' ').trim();
    if (!fullText && !channel) return null;

    const rawCardText = (card.textContent || '').toLowerCase();
    const isSuggested =
      rawCardText.includes('suggested for you') ||
      rawCardText.includes('reels and short videos') ||
      rawCardText.includes('people you may know');

    return {
      title: (fullText || channel).slice(0, 500),
      channel,
      tags: extractHashtags(fullText),
      isSuggested,
    };
  }

  // TikTok
  const creatorEl =
    card.querySelector('[data-e2e="video-author-uniqueid"]') ||
    card.querySelector('[data-e2e="search-card-user-unique-id"]') ||
    card.querySelector('a[href^="/@"]');
  const channel = (creatorEl?.textContent || '').trim().replace(/^@/, '');

  const descEl =
    card.querySelector('[data-e2e="video-desc"]') ||
    card.querySelector('[data-e2e="search-card-video-caption"]') ||
    card.querySelector('h1');
  const descText = (descEl?.textContent || '').trim();

  const tagEls = Array.from(card.querySelectorAll('a[href*="/tag/"]'))
    .map((a) => (a.textContent || '').trim().replace(/^#/, '').toLowerCase())
    .filter(Boolean);

  const combinedText = descText || (card.textContent || '').trim().slice(0, 300);
  if (!combinedText && !channel) return null;

  return {
    title: combinedText.slice(0, 500),
    channel,
    tags: Array.from(new Set([...tagEls, ...extractHashtags(combinedText)])),
    isSuggested: false,
  };
}

function applyStrictDetoxStyles(): void {
  const existing = document.getElementById('algo-social-detox-style');
  if (!PLATFORM || !strictDetox || !isPlatformEnabled()) {
    existing?.remove();
    return;
  }
  if (existing) return;

  let css = '';
  if (PLATFORM === 'instagram') {
    css = `
      a[href="/reels/"],
      a[href="/explore/"],
      a[href="/reels"] {
        display: none !important;
      }
    `;
  } else if (PLATFORM === 'facebook') {
    css = `
      div[role="complementary"],
      a[href*="/reel"],
      div[aria-label="Reels"] {
        display: none !important;
      }
    `;
  } else if (PLATFORM === 'tiktok') {
    css = `
      a[href*="/explore"],
      a[href*="/live"],
      div[data-e2e="nav-live"],
      div[data-e2e="nav-explore"] {
        display: none !important;
      }
    `;
  }

  const style = document.createElement('style');
  style.id = 'algo-social-detox-style';
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);
}

function sendSocialFeedback(
  action: 'allow_similar' | 'hide_similar',
  title: string,
  creator: string,
): void {
  chrome.runtime
    .sendMessage({
      type: 'ALGO_SOCIAL_FEEDBACK',
      feedback: {
        content_key: `${PLATFORM}:${creator.toLowerCase()}:${title.slice(0, 40)}`,
        title: title.slice(0, 140),
        creator,
        reported_labels: [PLATFORM || 'social'],
        action,
      },
    })
    .catch(() => {});
}

function pauseMediaIn(card: HTMLElement): void {
  card.querySelectorAll('video').forEach((v) => {
    try {
      v.pause();
      v.muted = true;
    } catch {
      // ignore autoplay/media errors
    }
  });
}

function maybeSkipTikTokCard(card: HTMLElement): void {
  if (PLATFORM !== 'tiktok' || filterMode !== 'hide') return;
  const now = Date.now();
  if (now - lastTikTokSkipAt < 1400) return;

  const rect = card.getBoundingClientRect();
  const isInViewport = rect.top >= -120 && rect.top < window.innerHeight * 0.65;
  if (!isInViewport) return;

  lastTikTokSkipAt = now;
  const nextBtn = document.querySelector<HTMLButtonElement>(
    'button[data-e2e="arrow-right"], button[aria-label*="next video" i], button[aria-label*="Go to next" i]',
  );
  if (nextBtn) {
    nextBtn.click();
  }
}

function maybeSkipInstagramReel(card: HTMLElement): void {
  if (PLATFORM !== 'instagram' || card.dataset.algoReel !== '1') return;
  const now = Date.now();
  if (now - lastReelSkipAt < 1400) return;

  const rect = card.getBoundingClientRect();
  const isInViewport = rect.top >= -140 && rect.top < window.innerHeight * 0.65;
  if (!isInViewport) return;

  lastReelSkipAt = now;

  // Try clicking Instagram's next reel button if present
  const nextBtn = document.querySelector<HTMLElement>(
    'button[aria-label*="Next" i], div[role="button"][aria-label*="Next" i], svg[aria-label*="Down" i]',
  );
  if (nextBtn) {
    (nextBtn.closest('button, div[role="button"]') as HTMLElement | null)?.click();
    return;
  }

  // Fallback: scroll the nearest scrollable ancestor down one Reel height
  let scroller: HTMLElement | null = card.parentElement;
  while (scroller && scroller !== document.body) {
    if (scroller.scrollHeight > scroller.clientHeight + 100) {
      scroller.scrollBy({ top: Math.max(window.innerHeight * 0.9, rect.height), behavior: 'smooth' });
      return;
    }
    scroller = scroller.parentElement;
  }
  window.scrollBy({ top: window.innerHeight * 0.9, behavior: 'smooth' });
}

function ensureInlineActions(card: HTMLElement, meta: ExtractedPost): void {
  if (!meta.channel || card.querySelector('.algo-social-actions')) return;
  const isReel = card.dataset.algoReel === '1';
  if (isReel && getComputedStyle(card).position === 'static') {
    card.style.position = 'relative';
  }

  const bar = document.createElement('div');
  bar.className = 'algo-social-actions';
  bar.style.cssText = isReel
    ? [
        'position:absolute',
        'top:12px',
        'left:12px',
        'z-index:45',
        'display:flex',
        'align-items:center',
        'gap:6px',
        'padding:4px 8px',
        'background:rgba(247,242,236,0.94)',
        'border:1px solid #E9E4DE',
        'border-radius:999px',
        'box-shadow:0 4px 12px rgba(23,23,23,0.18)',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
        'font-size:11px',
      ].join(';')
    : [
        'display:flex',
        'align-items:center',
        'justify-content:flex-end',
        'gap:6px',
        'padding:4px 10px',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
        'font-size:11px',
      ].join(';');

  const label = document.createElement('span');
  label.textContent = 'ALGO';
  label.style.cssText = isReel
    ? 'color:#FF7417;font-weight:800;letter-spacing:0.04em;'
    : 'color:#77716B;font-weight:700;letter-spacing:0.04em;margin-right:auto;';

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.textContent = isReel ? '+ More' : `+ More from ${meta.channel.slice(0, 18)}`;
  moreBtn.style.cssText =
    'border:1px solid #E9E4DE;background:#FFFFFF;color:#171717;border-radius:999px;padding:2px 8px;cursor:pointer;font-size:11px;font-weight:600;';
  moreBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    sendSocialFeedback('allow_similar', meta.title, meta.channel);
    moreBtn.textContent = 'Boosted';
    moreBtn.style.background = '#EAF6EE';
    moreBtn.style.color = '#1F8A4C';
  };

  const neverBtn = document.createElement('button');
  neverBtn.type = 'button';
  neverBtn.textContent = 'Never show';
  neverBtn.style.cssText =
    'border:1px solid rgba(196,61,47,0.3);background:#FDECEC;color:#C43D2F;border-radius:999px;padding:2px 8px;cursor:pointer;font-size:11px;font-weight:600;';
  neverBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    sendSocialFeedback('hide_similar', meta.title, meta.channel);
    pauseMediaIn(card);
    card.dataset.algoDecision = 'block';
    if (isReel) {
      maybeSkipInstagramReel(card);
    } else {
      card.style.display = 'none';
    }
    hiddenCount += 1;
    updateFloatingPill();
  };

  bar.append(label, moreBtn, neverBtn);
  card.appendChild(bar);
}

function resetCard(card: HTMLElement): void {
  card.style.display = '';
  card.style.opacity = '';
  card.style.filter = '';
  card.dataset.algoDecision = '';
  card.querySelector('.algo-social-overlay')?.remove();
  card.querySelector('.algo-social-actions')?.remove();
}

function evaluateCard(card: HTMLElement): void {
  if (!PLATFORM) return;

  if (!currentProfile || !isPlatformEnabled()) {
    resetCard(card);
    return;
  }

  if (card.dataset.algoRevealed === '1') return;

  // Skip nested articles inside an already-processed card
  const parentCard = card.parentElement?.closest(getCardSelectors(PLATFORM));
  if (parentCard && parentCard !== card) return;

  const meta = extractPostMetadata(card, PLATFORM);
  if (!meta) return;

  let blocked = false;
  let reason = '';

  if (strictDetox && meta.isSuggested) {
    blocked = true;
    reason = 'Strict Detox: Suggested post';
  } else {
    const { evaluation } = evaluateCardMetadata(currentProfile, {
      title: meta.title,
      channel: meta.channel,
      tags: meta.tags,
    });
    if (evaluation.decision === 'filter') {
      blocked = true;
      reason = `Rank ${evaluation.matched_rule.rank}: ${evaluation.matched_rule.matched_value}`;
    }
  }

  card.querySelector('.algo-social-overlay')?.remove();

  if (blocked) {
    card.dataset.algoDecision = 'block';
    pauseMediaIn(card);
    const isReel = card.dataset.algoReel === '1';

    if (filterMode === 'hide' && !isReel) {
      card.style.display = 'none';
      maybeSkipTikTokCard(card);
    } else {
      card.style.display = '';
      card.style.opacity = isReel && filterMode === 'hide' ? '0.08' : '0.2';
      card.style.filter = 'grayscale(1)';
      if (getComputedStyle(card).position === 'static') {
        card.style.position = 'relative';
      }

      if (isReel && filterMode === 'hide') {
        maybeSkipInstagramReel(card);
      }

      const overlay = document.createElement('div');
      overlay.className = 'algo-social-overlay';
      overlay.style.cssText = [
        'position:absolute',
        'top:12px',
        'left:12px',
        'right:12px',
        'z-index:50',
        'background:#F7F2EC',
        'color:#171717',
        'border:1px solid #E9E4DE',
        'box-shadow:0 8px 24px rgba(23,23,23,0.18)',
        'padding:8px 12px',
        'border-radius:12px',
        'font-size:12px',
        'display:flex',
        'justify-content:space-between',
        'align-items:center',
        'gap:8px',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
      ].join(';');

      const txt = document.createElement('span');
      txt.textContent = `ALGO filtered · ${reason}`;

      const btnGroup = document.createElement('div');
      btnGroup.style.cssText = 'display:flex;gap:6px;flex-shrink:0;';

      if (isReel) {
        const skipBtn = document.createElement('button');
        skipBtn.type = 'button';
        skipBtn.textContent = 'Next Reel';
        skipBtn.style.cssText =
          'background:#FF7417;color:#FFFFFF;border:0;border-radius:999px;padding:4px 10px;cursor:pointer;font-weight:700;font-size:11px;';
        skipBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastReelSkipAt = 0;
          maybeSkipInstagramReel(card);
        };
        btnGroup.appendChild(skipBtn);
      }

      const showBtn = document.createElement('button');
      showBtn.type = 'button';
      showBtn.textContent = 'Show';
      showBtn.style.cssText =
        'background:#FFFFFF;color:#171717;border:1px solid #E9E4DE;border-radius:999px;padding:4px 10px;cursor:pointer;font-weight:600;font-size:11px;';
      showBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        card.dataset.algoRevealed = '1';
        card.style.opacity = '1';
        card.style.filter = 'none';
        overlay.remove();
      };
      btnGroup.appendChild(showBtn);

      overlay.append(txt, btnGroup);
      card.appendChild(overlay);
    }
  } else {
    card.dataset.algoDecision = 'allow';
    card.style.display = '';
    card.style.opacity = '';
    card.style.filter = '';
    ensureInlineActions(card, meta);
  }
}

function updateFloatingPill(): void {
  if (!PLATFORM) return;
  let pill = document.getElementById('algo-social-pill');
  if (!currentProfile || !isPlatformEnabled()) {
    pill?.remove();
    return;
  }

  if (!pill) {
    pill = document.createElement('div');
    pill.id = 'algo-social-pill';
    const isMobileViewport = window.innerWidth <= 640;
    pill.style.cssText = [
      'position:fixed',
      `bottom:${isMobileViewport ? '68px' : '16px'}`,
      `right:${isMobileViewport ? '12px' : '16px'}`,
      'z-index:99999',
      'background:#F7F2EC',
      'color:#171717',
      `padding:${isMobileViewport ? '6px 10px' : '8px 14px'}`,
      'border-radius:999px',
      `font-size:${isMobileViewport ? '11px' : '12px'}`,
      'font-weight:600',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
      'box-shadow:0 8px 24px rgba(23,23,23,0.16)',
      'display:flex',
      'align-items:center',
      'gap:6px',
      'cursor:pointer',
      'border:1px solid #E9E4DE',
      'max-width:calc(100vw - 24px)',
      'overflow:hidden',
      'white-space:nowrap',
    ].join(';');
    pill.title = 'Click to open ALGO Control Center';
    pill.onclick = () => {
      try {
        const u = new URL(apiBase);
        const safe =
          u.protocol === 'https:' ||
          (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
        window.open(safe ? u.href : 'https://github.com/venu-glitch/ALGO_DETOX', '_blank', 'noopener,noreferrer');
      } catch {
        window.open('https://github.com/venu-glitch/ALGO_DETOX', '_blank', 'noopener,noreferrer');
      }
    };
    document.body.appendChild(pill);
  }

  const esc = (s: string) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const detoxBadge = strictDetox
    ? '<span style="background:#FFF0E4;color:#FF7417;padding:1px 6px;border-radius:999px;font-size:10px;border:1px solid rgba(255,116,23,0.3);">DETOX</span>'
    : '';
  const surfaceLabel =
    PLATFORM === 'instagram' && isInstagramReelsRoute() ? 'IG Reels' : PLATFORM_LABEL[PLATFORM];
  const verb = filterMode === 'hide' ? 'filtered' : 'dimmed';
  pill.innerHTML = `
    <span style="width:8px;height:8px;border-radius:50%;background:#FF7417;display:inline-block;"></span>
    <span>ALGO &middot; ${esc(surfaceLabel)}</span>
    <span style="color:#77716B;">${esc(currentProfile.name)}</span>
    ${detoxBadge}
    <span style="color:#77716B;">${scannedCount} scanned</span>
    <span style="color:#FF7417;">${hiddenCount} ${verb}</span>
  `;
}

function scanAllCards(): void {
  if (!PLATFORM) return;
  applyStrictDetoxStyles();

  const cards = collectCards(PLATFORM);
  let count = 0;
  cards.forEach((card) => {
    evaluateCard(card);
    if (card.dataset.algoDecision === 'block') count += 1;
  });
  scannedCount = cards.length;
  hiddenCount = count;
  updateFloatingPill();
}

let scanTimer: number | null = null;
function scheduleScan(): void {
  if (scanTimer !== null) return;
  scanTimer = window.setTimeout(() => {
    scanTimer = null;
    scanAllCards();
  }, 180);
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'ALGO_PROFILE_UPDATED') {
    currentProfile = msg.activeProfile || null;
    currentState = msg.activeState || null;
    if (msg.filterMode === 'hide' || msg.filterMode === 'dim') filterMode = msg.filterMode;
    if (typeof msg.strictDetox === 'boolean') strictDetox = msg.strictDetox;
    if (msg.enabledPlatforms) {
      enabledPlatforms = { ...DEFAULT_PLATFORMS, ...msg.enabledPlatforms };
    }
    if (msg.apiBase) apiBase = msg.apiBase;

    // Clear manual reveals on profile switch
    document.querySelectorAll<HTMLElement>('[data-algo-revealed="1"]').forEach((el) => {
      delete el.dataset.algoRevealed;
    });
    scanAllCards();
    sendResponse({ ok: true, hiddenCount });
  }
  if (msg?.type === 'ALGO_GET_PAGE_STATS') {
    sendResponse({ hiddenCount });
  }
});

if (PLATFORM) {
  chrome.storage.local
    .get([
      'activeProfile',
      'activeState',
      'filterMode',
      'strictDetox',
      'enabledPlatforms',
      'apiBase',
    ])
    .then((data) => {
      currentProfile = (data.activeProfile as PreferenceProfile) || null;
      currentState = (data.activeState as ActivePreference) || null;
      filterMode = (data.filterMode as 'hide' | 'dim') || 'hide';
      strictDetox = Boolean(data.strictDetox);
      if (data.enabledPlatforms) {
        enabledPlatforms = {
          ...DEFAULT_PLATFORMS,
          ...(data.enabledPlatforms as Partial<PlatformToggleMap>),
        };
      }
      if (data.apiBase) apiBase = data.apiBase as string;
      scanAllCards();
    });

  const observer = new MutationObserver(() => scheduleScan());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('scroll', () => scheduleScan(), { passive: true, capture: true });

  // Handle SPA route changes on Instagram, Facebook, and TikTok
  let lastHref = window.location.href;
  window.setInterval(() => {
    if (window.location.href !== lastHref) {
      lastHref = window.location.href;
      scheduleScan();
    }
  }, 800);
}
