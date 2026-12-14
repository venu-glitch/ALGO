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
let lastTikTokSkipAt = 0;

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
    const creatorEl =
      card.querySelector('header a[href^="/"]') ||
      card.querySelector('a[role="link"][href^="/"] span') ||
      card.querySelector('a[href^="/"]');
    const channel = (creatorEl?.textContent || '').trim().replace(/^@/, '');

    const textParts: string[] = [];
    card.querySelectorAll('h1, span[dir="auto"], li span').forEach((el) => {
      const t = (el.textContent || '').trim();
      if (t.length >= 4 && t.length <= 400 && !textParts.includes(t)) {
        textParts.push(t);
      }
    });
    card.querySelectorAll('img[alt]').forEach((img) => {
      const alt = (img.getAttribute('alt') || '').trim();
      if (alt.length >= 12 && !alt.toLowerCase().includes('profile picture')) {
        textParts.push(alt);
      }
    });

    const fullText = textParts.join(' ').trim();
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

function ensureInlineActions(card: HTMLElement, meta: ExtractedPost): void {
  if (!meta.channel || card.querySelector('.algo-social-actions')) return;
  const bar = document.createElement('div');
  bar.className = 'algo-social-actions';
  bar.style.cssText = [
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
  label.style.cssText = 'color:#64748b;font-weight:700;letter-spacing:0.04em;margin-right:auto;';

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.textContent = `+ More from ${meta.channel.slice(0, 18)}`;
  moreBtn.style.cssText =
    'border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:999px;padding:2px 8px;cursor:pointer;font-size:11px;font-weight:600;';
  moreBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    sendSocialFeedback('allow_similar', meta.title, meta.channel);
    moreBtn.textContent = 'Boosted ✓';
    moreBtn.style.background = '#dcfce7';
    moreBtn.style.color = '#166534';
  };

  const neverBtn = document.createElement('button');
  neverBtn.type = 'button';
  neverBtn.textContent = 'Never show';
  neverBtn.style.cssText =
    'border:1px solid #fecdd3;background:#fff1f2;color:#be123c;border-radius:999px;padding:2px 8px;cursor:pointer;font-size:11px;font-weight:600;';
  neverBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    sendSocialFeedback('hide_similar', meta.title, meta.channel);
    pauseMediaIn(card);
    card.style.display = 'none';
    card.dataset.algoDecision = 'block';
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

    if (filterMode === 'hide') {
      card.style.display = 'none';
      maybeSkipTikTokCard(card);
    } else {
      card.style.display = '';
      card.style.opacity = '0.2';
      card.style.filter = 'grayscale(1)';
      card.style.position = 'relative';

      const overlay = document.createElement('div');
      overlay.className = 'algo-social-overlay';
      overlay.style.cssText = [
        'position:absolute',
        'top:8px',
        'left:8px',
        'right:8px',
        'z-index:40',
        'background:rgba(15,23,42,0.92)',
        'color:#f8fafc',
        'padding:6px 10px',
        'border-radius:8px',
        'font-size:11px',
        'display:flex',
        'justify-content:space-between',
        'align-items:center',
        'gap:8px',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
      ].join(';');

      const txt = document.createElement('span');
      txt.textContent = `ALGO filtered • ${reason}`;

      const showBtn = document.createElement('button');
      showBtn.type = 'button';
      showBtn.textContent = 'Show';
      showBtn.style.cssText =
        'background:#38bdf8;color:#0f172a;border:0;border-radius:5px;padding:3px 8px;cursor:pointer;font-weight:700;font-size:11px;';
      showBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        card.dataset.algoRevealed = '1';
        card.style.opacity = '1';
        card.style.filter = 'none';
        overlay.remove();
      };

      overlay.append(txt, showBtn);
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
    pill.style.cssText = [
      'position:fixed',
      'bottom:16px',
      'right:16px',
      'z-index:99999',
      'background:#F7F2EC',
      'color:#171717',
      'padding:8px 14px',
      'border-radius:999px',
      'font-size:12px',
      'font-weight:600',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
      'box-shadow:0 8px 24px rgba(23,23,23,0.16)',
      'display:flex',
      'align-items:center',
      'gap:8px',
      'cursor:pointer',
      'border:1px solid #E9E4DE',
    ].join(';');
    pill.title = 'Click to open ALGO Control Center';
    pill.onclick = () => window.open(apiBase, '_blank');
    document.body.appendChild(pill);
  }

  const detoxBadge = strictDetox
    ? '<span style="background:#FFF0E4;color:#FF7417;padding:1px 6px;border-radius:999px;font-size:10px;border:1px solid rgba(255,116,23,0.3);">DETOX</span>'
    : '';
  const verb = filterMode === 'hide' ? 'hidden' : 'dimmed';
  pill.innerHTML = `
    <span style="width:8px;height:8px;border-radius:50%;background:#FF7417;display:inline-block;"></span>
    <span>ALGO &middot; ${PLATFORM_LABEL[PLATFORM]}</span>
    <span style="color:#77716B;">${currentProfile.name}</span>
    ${detoxBadge}
    <span style="color:#FF7417;">${hiddenCount} ${verb}</span>
  `;
}

function scanAllCards(): void {
  if (!PLATFORM) return;
  applyStrictDetoxStyles();

  const cards = document.querySelectorAll<HTMLElement>(getCardSelectors(PLATFORM));
  let count = 0;
  cards.forEach((card) => {
    evaluateCard(card);
    if (card.dataset.algoDecision === 'block') count += 1;
  });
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

  // Handle SPA route changes on Instagram, Facebook, and TikTok
  let lastHref = window.location.href;
  window.setInterval(() => {
    if (window.location.href !== lastHref) {
      lastHref = window.location.href;
      scheduleScan();
    }
  }, 800);
}
