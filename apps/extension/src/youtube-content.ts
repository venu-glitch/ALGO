import { CHILD_SAFE_TIER_META, evaluateCardMetadata } from '@algo/preferences';
import type { ActivePreference, DiscoveryItem, PreferenceProfile } from '@algo/shared';

const CARD_SELECTORS = [
  'ytd-rich-item-renderer',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-reel-item-renderer',
  'ytm-rich-item-renderer',
  'ytm-video-with-context-renderer',
  'ytm-compact-video-renderer',
  'ytm-reel-item-renderer',
  'ytm-shorts-lockup-view-model',
].join(', ');

function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSafeUrl(raw: string, fallback = 'https://www.youtube.com/'): string {
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:') return u.href;
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) {
      return u.href;
    }
  } catch {
    // invalid URL
  }
  return fallback;
}

let currentProfile: PreferenceProfile | null = null;
let currentState: ActivePreference | null = null;
let discoveryItems: DiscoveryItem[] = [];
let filterMode: 'hide' | 'dim' = 'hide';
let autoSteer = true;
let strictDetox = false;
let youtubeEnabled = true;
let shortsScannedCount = 0;
let lastShortSkipAt = 0;
let isMutatingAlgoDom = false;
let shortsMutationTimer: number | null = null;
let apiBase = 'https://algo--u6uudcs2.preview.devinapps.com';
let hiddenCount = 0;

function isYouTubeDarkMode(): boolean {
  return (
    document.documentElement.hasAttribute('dark') ||
    document.body?.hasAttribute('dark') ||
    getComputedStyle(document.documentElement).backgroundColor === 'rgb(15, 15, 15)'
  );
}

function applyStrictDetoxStyles(): void {
  const existing = document.getElementById('algo-detox-style');
  if (!strictDetox || !youtubeEnabled) {
    existing?.remove();
    return;
  }
  if (existing) return;
  const style = document.createElement('style');
  style.id = 'algo-detox-style';
  style.textContent = `
    ytd-reel-shelf-renderer,
    ytd-rich-shelf-renderer[is-shorts],
    ytd-guide-entry-renderer a[title="Shorts"],
    ytd-mini-guide-entry-renderer[aria-label="Shorts"],
    ytd-watch-next-secondary-results-renderer,
    #related,
    ytm-reel-shelf-renderer,
    ytm-pivot-bar-item-renderer .pivot-shorts,
    ytm-item-section-renderer[section-identifier="related-items"] {
      display: none !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

/**
 * Renders ALGO's ranked Discovery Feed seamlessly inside YouTube's native Home page (https://www.youtube.com/)
 * so the URL stays clean, the search bar stays empty, and everything happens silently in the background.
 */
function renderNativeHomeFeed(): void {
  const isHome = window.location.pathname === '/' || window.location.pathname === '';
  const shouldShowNativeFeed = Boolean(
    youtubeEnabled && isHome && autoSteer && currentProfile && discoveryItems.length > 0,
  );

  let homeStyle = document.getElementById('algo-home-hide-style') as HTMLStyleElement | null;
  let container = document.getElementById('algo-native-home-feed') as HTMLDivElement | null;

  if (!shouldShowNativeFeed) {
    homeStyle?.remove();
    container?.remove();
    return;
  }

  // Fail-open: locate a valid YouTube Home host BEFORE hiding native content so a selector
  // change or unmounted page never leaves the user with a blank screen.
  const host =
    document.querySelector('ytd-browse[page-subtype="home"] ytd-rich-grid-renderer') ||
    document.querySelector('ytd-browse[page-subtype="home"] #primary') ||
    document.querySelector('ytd-browse[page-subtype="home"]') ||
    document.querySelector('ytm-browse ytm-rich-grid-renderer') ||
    document.querySelector('ytm-browse .tab-content') ||
    document.querySelector('ytm-browse');
  if (!host) {
    homeStyle?.remove();
    container?.remove();
    return;
  }

  // Hide YouTube's default empty nudge / cluttered home grid only while on Home with a valid host
  if (!homeStyle) {
    homeStyle = document.createElement('style');
    homeStyle.id = 'algo-home-hide-style';
    homeStyle.textContent = `
      ytd-browse[page-subtype="home"] ytd-rich-grid-renderer > #contents,
      ytd-browse[page-subtype="home"] ytd-feed-nudge-renderer,
      ytd-browse[page-subtype="home"] ytd-feed-filter-chip-bar-renderer,
      ytd-browse[page-subtype="home"] #chips-wrapper,
      ytm-browse ytm-rich-grid-renderer > .rich-grid-renderer-contents,
      ytm-browse ytm-section-list-renderer > lazy-list {
        display: none !important;
      }
      #frosted-glass.with-chipbar {
        height: 56px !important;
      }
      #algo-native-home-feed {
        width: 100%;
        max-width: 1520px;
        margin: 0 auto;
        padding: 20px 24px 80px 24px;
        box-sizing: border-box;
        font-family: "Roboto", "Arial", sans-serif;
        position: relative;
        z-index: 1;
      }
      .algo-yt-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(310px, 100%), 1fr));
        gap: 24px 16px;
      }
      @media (max-width: 640px) {
        #algo-native-home-feed {
          padding: 12px 12px 92px 12px;
        }
        .algo-yt-grid {
          grid-template-columns: 1fr;
          gap: 18px;
        }
      }
      .algo-yt-card {
        display: flex;
        flex-direction: column;
        cursor: pointer;
        text-decoration: none;
        color: inherit;
      }
      .algo-yt-thumb-wrap {
        position: relative;
        width: 100%;
        aspect-ratio: 16 / 9;
        border-radius: 12px;
        overflow: hidden;
        background: #0f172a;
      }
      .algo-yt-thumb {
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: transform 0.18s ease;
      }
      .algo-yt-card:hover .algo-yt-thumb {
        transform: scale(1.02);
      }
      .algo-yt-duration {
        position: absolute;
        bottom: 8px;
        right: 8px;
        background: rgba(0, 0, 0, 0.82);
        color: #fff;
        font-size: 12px;
        font-weight: 500;
        padding: 2px 6px;
        border-radius: 4px;
      }
      .algo-yt-title {
        font-size: 15px;
        font-weight: 600;
        line-height: 1.35;
        margin: 10px 0 4px 0;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .algo-yt-meta {
        font-size: 13px;
        opacity: 0.72;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .algo-yt-actions {
        display: flex;
        gap: 8px;
        margin-top: 6px;
        opacity: 0;
        transition: opacity 0.15s ease;
      }
      .algo-yt-card:hover .algo-yt-actions {
        opacity: 1;
      }
      .algo-yt-act-btn {
        border: none;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
      }
    `;
    (document.head || document.documentElement).appendChild(homeStyle);
  }

  const dark = isYouTubeDarkMode();
  const textColor = dark ? '#f1f1f1' : '#0f0f0f';
  const mutedBg = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';

  const renderKey = `${currentProfile!.profile_id}:${currentState?.version ?? 0}:${currentProfile!.child_safe_age || 'off'}:${currentProfile!.block_ai_content ? 'noai' : 'ai'}:${discoveryItems
    .map((i) => i.video_id)
    .join(',')}:${dark}`;

  if (container && container.dataset.algoRenderKey === renderKey) {
    return;
  }

  if (!container) {
    container = document.createElement('div');
    container.id = 'algo-native-home-feed';
    host.prepend(container);
  }
  container.dataset.algoRenderKey = renderKey;
  container.style.color = textColor;

  const lang = currentProfile!.languages?.[0] || 'Any';
  const place = currentProfile!.geography?.[0] || 'Global';

  container.innerHTML = '';

  // Subtle native-feeling chip header (no search query exposed!)
  const header = document.createElement('div');
  header.style.cssText =
    'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:18px;';

  const left = document.createElement('div');
  left.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';
  const childBadge =
    currentProfile!.child_safe_age && currentProfile!.child_safe_age !== 'off'
      ? `<span style="background:#FF7417;color:#fff;padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;" title="Metadata-based Family Filter — not a parental-control guarantee">Family Filter · ${escapeHtml(CHILD_SAFE_TIER_META[currentProfile!.child_safe_age].shortLabel)}</span>`
      : '';
  const noAiBadge = currentProfile!.block_ai_content
    ? `<span style="background:#171717;color:#fff;padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;" title="AI-label & AI-slop metadata filter — unlabelled AI can pass">AI-Label Filter</span>`
    : '';
  left.innerHTML = `
    <span style="display:inline-flex;align-items:center;gap:6px;background:${dark ? '#fff' : '#0f0f0f'};color:${dark ? '#0f0f0f' : '#fff'};padding:6px 12px;border-radius:8px;font-size:13px;font-weight:600;">
      <span style="width:7px;height:7px;border-radius:999px;background:#10b981;display:inline-block;"></span>
      ${escapeHtml(currentProfile!.name)}
    </span>
    <span style="background:${mutedBg};padding:6px 12px;border-radius:8px;font-size:13px;font-weight:500;">
      ${escapeHtml(lang)} &bull; ${escapeHtml(place)}
    </span>
    ${childBadge}
    ${noAiBadge}
  `;
  header.appendChild(left);

  const right = document.createElement('div');
  right.style.cssText = 'display:flex;align-items:center;gap:8px;';
  const openAlgoBtn = document.createElement('button');
  openAlgoBtn.textContent = 'Tune in ALGO ↗';
  openAlgoBtn.style.cssText = `border:none;background:${mutedBg};color:${textColor};padding:6px 12px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;`;
  openAlgoBtn.onclick = () =>
    window.open(sanitizeSafeUrl(apiBase, 'https://github.com/venu-glitch/ALGO_DETOX'), '_blank', 'noopener,noreferrer');
  right.appendChild(openAlgoBtn);
  header.appendChild(right);
  container.appendChild(header);

  // Native YouTube-style video grid
  const grid = document.createElement('div');
  grid.className = 'algo-yt-grid';

  for (const item of discoveryItems) {
    const card = document.createElement('div');
    card.className = 'algo-yt-card';

    const openWatch = () => {
      chrome.runtime
        .sendMessage({
          type: 'ALGO_YT_FEEDBACK',
          feedback: {
            content_key: item.video_id,
            title: item.title,
            creator: item.channel,
            reported_labels: [item.category, item.subcategory],
            action: 'watched',
          },
        })
        .catch(() => {});
      window.location.assign(`https://www.youtube.com/watch?v=${encodeURIComponent(item.video_id)}`);
    };

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'algo-yt-thumb-wrap';
    thumbWrap.onclick = openWatch;
    const safeThumb = sanitizeSafeUrl(
      item.thumbnail_url,
      `https://i.ytimg.com/vi/${encodeURIComponent(item.video_id)}/hqdefault.jpg`,
    );
    thumbWrap.innerHTML = `
      <img class="algo-yt-thumb" src="${escapeHtml(safeThumb)}" alt="" loading="lazy" />
      <span class="algo-yt-duration">${escapeHtml(item.duration || '')}</span>
    `;
    card.appendChild(thumbWrap);

    const titleEl = document.createElement('div');
    titleEl.className = 'algo-yt-title';
    titleEl.textContent = item.title;
    titleEl.onclick = openWatch;
    card.appendChild(titleEl);

    const metaEl = document.createElement('div');
    metaEl.className = 'algo-yt-meta';
    const scoreTag = item.ranking
      ? item.ranking.bucket === 'explore'
        ? `Discovery`
        : `${item.ranking.final_score}% match`
      : '';
    metaEl.innerHTML = `<span>${escapeHtml(item.channel)}</span><span style="font-size:11px;opacity:0.8;">${escapeHtml(scoreTag)}</span>`;
    card.appendChild(metaEl);

    const actions = document.createElement('div');
    actions.className = 'algo-yt-actions';

    const moreBtn = document.createElement('button');
    moreBtn.className = 'algo-yt-act-btn';
    moreBtn.textContent = '+ More like this';
    moreBtn.style.cssText = 'background:#dcfce7;color:#166534;';
    moreBtn.onclick = (e) => {
      e.stopPropagation();
      moreBtn.textContent = 'Boosted ✓';
      chrome.runtime
        .sendMessage({
          type: 'ALGO_YT_FEEDBACK',
          feedback: {
            content_key: item.video_id,
            title: item.title,
            creator: item.channel,
            reported_labels: [item.category, item.subcategory],
            action: 'allow_similar',
          },
        })
        .catch(() => {});
    };

    const hideBtn = document.createElement('button');
    hideBtn.className = 'algo-yt-act-btn';
    hideBtn.textContent = 'Never show';
    hideBtn.style.cssText = 'background:#ffe4e6;color:#9f1239;';
    hideBtn.onclick = (e) => {
      e.stopPropagation();
      card.style.display = 'none';
      chrome.runtime
        .sendMessage({
          type: 'ALGO_YT_FEEDBACK',
          feedback: {
            content_key: item.video_id,
            title: item.title,
            creator: item.channel,
            reported_labels: [item.category, item.subcategory],
            action: 'hide_similar',
          },
        })
        .catch(() => {});
    };

    actions.appendChild(moreBtn);
    actions.appendChild(hideBtn);
    card.appendChild(actions);

    grid.appendChild(card);
  }

  container.appendChild(grid);
}

function extractCardMetadata(card: Element): { title: string; channel?: string } | null {
  const titleEl = card.querySelector(
    '#video-title, a#video-title-link, h3 a, .media-item-headline, .compact-media-item-headline, .shortsLockupViewModelHostMetadataTitle',
  );
  const title = titleEl?.textContent?.trim();
  if (!title) return null;

  const channelEl = card.querySelector(
    '#channel-name #text, ytd-channel-name #text, .ytd-channel-name a, .ytm-badge-and-byline-item-byline, .compact-media-item-byline',
  );
  const channel = channelEl?.textContent?.trim() || undefined;
  return { title, channel };
}

function isYouTubeShortsRoute(): boolean {
  return window.location.pathname.toLowerCase().startsWith('/shorts');
}

function advanceToNextShort(): void {
  const now = Date.now();
  if (now - lastShortSkipAt < 1500) return;
  lastShortSkipAt = now;
  const isVisible = (el: HTMLElement): boolean => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && window.getComputedStyle(el).visibility !== 'hidden';
  };
  const prioritizedSelectors = [
    '#navigation-button-down button',
    'button[aria-label="Next video"]',
    'ytd-shorts button[aria-label*="Next"]',
  ];
  for (const sel of prioritizedSelectors) {
    const candidates = Array.from(document.querySelectorAll<HTMLButtonElement>(sel));
    const visibleBtn = candidates.find(isVisible);
    if (visibleBtn) {
      visibleBtn.click();
      window.setTimeout(() => scanPage(), 450);
      return;
    }
  }
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true }),
  );
  window.setTimeout(() => scanPage(), 450);
}

function findVisibleShortsChannelLink(shortEl: HTMLElement): HTMLAnchorElement | null {
  const selector =
    'yt-reel-channel-bar-view-model a, ytd-channel-name a, a[href^="/@"], a[href*="/channel/"]';
  const inside = shortEl.querySelector<HTMLAnchorElement>(selector);
  if (inside) return inside;

  const scope =
    shortEl.closest<HTMLElement>(
      '[is-active], .reel-video-in-sequence, #shorts-inner-container, ytd-shorts',
    ) || document.body;
  const candidates = Array.from(scope.querySelectorAll<HTMLAnchorElement>(selector));
  for (const link of candidates) {
    const rect = link.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight) {
      return link;
    }
  }
  return candidates[0] || null;
}

function extractShortMetadata(shortEl: HTMLElement): { title: string; channel?: string } {
  const scope =
    shortEl.closest<HTMLElement>(
      '[is-active], .reel-video-in-sequence, #shorts-inner-container, ytd-shorts',
    ) || shortEl;
  const titleEl =
    shortEl.querySelector(
      'yt-shorts-video-title-view-model, h2.ytShortsVideoTitleViewModelShortsVideoTitle, ytd-reel-player-header-renderer h2, #overlay h2, .title',
    ) ||
    scope.querySelector(
      'yt-shorts-video-title-view-model, h2.ytShortsVideoTitleViewModelShortsVideoTitle, ytd-reel-player-header-renderer h2, #overlay h2',
    );
  let title = titleEl?.textContent?.trim() || '';
  const isActive = shortEl.hasAttribute('is-active') || isElementMostlyVisible(shortEl);
  if (!title && isActive) {
    title = document.title.replace(/\s*-\s*YouTube\s*$/i, '').trim();
  }
  const channelEl = isActive
    ? findVisibleShortsChannelLink(shortEl)
    : shortEl.querySelector<HTMLAnchorElement>(
        'yt-reel-channel-bar-view-model a, ytd-channel-name a, a[href^="/@"], a[href*="/channel/"]',
      );
  const rawChannel =
    channelEl?.textContent?.trim() ||
    channelEl?.getAttribute('href')?.match(/^\/(@[^/?#]+)/)?.[1] ||
    '';
  const channel = rawChannel.replace(/^@/, '') || undefined;
  return { title: title || channel || 'YouTube Short', channel };
}

function isElementMostlyVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.height === 0 || rect.width === 0) return false;
  const visibleH = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
  return visibleH > rect.height * 0.45;
}

function injectShortControls(shortEl: HTMLElement, meta: { title: string; channel?: string }): void {
  const creator = meta.channel || meta.title;
  if (!creator) return;
  const existing = shortEl.querySelector<HTMLElement>('.algo-short-controls');
  if (existing && existing.dataset.algoCreator === creator) return;
  existing?.remove();

  const bar = document.createElement('div');
  bar.className = 'algo-short-controls';
  bar.dataset.algoCreator = creator;
  bar.style.cssText =
    'position:absolute;top:14px;left:14px;z-index:990;display:flex;align-items:center;gap:6px;background:rgba(247,242,236,0.94);color:#171717;padding:5px 9px;border-radius:999px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:11px;font-weight:700;border:1px solid #E9E4DE;box-shadow:0 4px 14px rgba(23,23,23,0.18);pointer-events:auto;';

  const tag = document.createElement('span');
  tag.innerHTML = `<span style="display:inline-block;width:7px;height:7px;border-radius:999px;background:#FF7417;margin-right:5px;"></span>ALGO DETOX`;

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.textContent = '+ More';
  moreBtn.style.cssText =
    'background:#FF7417;color:#fff;border:0;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;';
  moreBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    chrome.runtime.sendMessage({
      type: 'ALGO_YT_FEEDBACK',
      feedback: {
        action: 'allow_similar',
        creator,
        title: meta.title,
      },
    });
    moreBtn.textContent = 'Boosted ✓';
  };

  const neverBtn = document.createElement('button');
  neverBtn.type = 'button';
  neverBtn.textContent = 'Never show';
  neverBtn.style.cssText =
    'background:#FFFFFF;color:#171717;border:1px solid #E9E4DE;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;';
  neverBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    chrome.runtime.sendMessage(
      {
        type: 'ALGO_YT_FEEDBACK',
        feedback: {
          action: 'hide_similar',
          creator,
          title: meta.title,
        },
      },
      () => {
        scanPage();
      },
    );
  };

  bar.append(tag, moreBtn, neverBtn);
  const pos = window.getComputedStyle(shortEl).position;
  if (pos === 'static') shortEl.style.position = 'relative';
  shortEl.appendChild(bar);
}

function scanYouTubeShorts(): void {
  shortsScannedCount = 0;
  hiddenCount = 0;
  if (!isYouTubeShortsRoute()) return;

  if (!currentProfile || !youtubeEnabled) {
    // Fail-open / Quick Pause: clear any Shorts overlays and controls so native playback resumes
    isMutatingAlgoDom = true;
    try {
      document
        .querySelectorAll<HTMLElement>(
          'ytd-reel-video-renderer, ytm-reel-video-renderer, reel-video-renderer',
        )
        .forEach((shortEl) => {
          const hadOverlay = Boolean(shortEl.querySelector('.algo-filter-overlay'));
          delete shortEl.dataset.algoFilterKey;
          if (hadOverlay) {
            const video = shortEl.querySelector('video') as HTMLVideoElement | null;
            if (video && video.paused) {
              video.muted = false;
            }
          }
        });
      document.querySelectorAll('.algo-filter-overlay, .algo-short-controls').forEach((el) => el.remove());
    } finally {
      isMutatingAlgoDom = false;
    }
    return;
  }

  const currentPath = window.location.pathname;
  isMutatingAlgoDom = true;
  try {
    let shortEls = Array.from(
      document.querySelectorAll<HTMLElement>(
        'ytd-reel-video-renderer, ytm-reel-video-renderer, reel-video-renderer',
      ),
    );
    if (shortEls.length === 0) {
      const vids = Array.from(document.querySelectorAll<HTMLVideoElement>('video'));
      const seen = new Set<HTMLElement>();
      for (const v of vids) {
        const host = (v.closest('#shorts-player') || v.parentElement) as HTMLElement | null;
        if (host && !seen.has(host)) {
          seen.add(host);
          shortEls.push(host);
        }
      }
    }

    for (const shortEl of shortEls) {
      shortsScannedCount += 1;
      if (shortEl.dataset.algoShortPath !== currentPath) {
        shortEl.dataset.algoShortPath = currentPath;
        delete shortEl.dataset.algoBypass;
        delete shortEl.dataset.algoFilterKey;
      }

      const meta = extractShortMetadata(shortEl);
      injectShortControls(shortEl, meta);

      if (shortEl.dataset.algoBypass === '1') {
        shortEl.querySelector('.algo-filter-overlay')?.remove();
        shortEl.dataset.algoFilterKey = 'bypass';
        continue;
      }

      const { evaluation } = evaluateCardMetadata(currentProfile, meta);
      const childTierMeta =
        currentProfile.child_safe_age && currentProfile.child_safe_age !== 'off'
          ? CHILD_SAFE_TIER_META[currentProfile.child_safe_age]
          : null;
      const childBlocksShorts = Boolean(childTierMeta?.blockShortsByDefault);
      const shouldFilter = evaluation.decision === 'filter' || strictDetox || childBlocksShorts;
      const reasonText =
        evaluation.decision === 'filter'
          ? `Rank ${evaluation.matched_rule.rank}: ${evaluation.matched_rule.matched_value}`
          : childBlocksShorts && childTierMeta
            ? `Family Filter (${childTierMeta.shortLabel}): Shorts hidden by default`
            : 'Strict Detox active (Shorts hidden)';

      const video = shortEl.querySelector<HTMLVideoElement>('video');
      const filterKey = `${currentPath}:${shouldFilter ? '1' : '0'}:${reasonText}:${meta.title.slice(0, 40)}:${meta.channel || ''}`;

      if (shouldFilter) {
        hiddenCount += 1;
        if (video && !video.paused) {
          video.pause();
          video.muted = true;
        }

        if (shortEl.dataset.algoFilterKey !== filterKey || !shortEl.querySelector('.algo-filter-overlay')) {
          shortEl.querySelector('.algo-filter-overlay')?.remove();
          shortEl.dataset.algoFilterKey = filterKey;

          const pos = window.getComputedStyle(shortEl).position;
          if (pos === 'static') shortEl.style.position = 'relative';

          const overlay = document.createElement('div');
          overlay.className = 'algo-filter-overlay';
          overlay.style.cssText =
            'position:absolute;inset:0;z-index:999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(23,23,23,0.92);color:#FFFFFF;padding:24px;text-align:center;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;pointer-events:auto;';
          overlay.innerHTML = `
            <div style="display:inline-flex;align-items:center;gap:6px;background:#FF7417;color:#fff;padding:4px 12px;border-radius:999px;font-size:11px;font-weight:700;">ALGO DETOX · Filtered Short</div>
            <div style="font-size:14px;font-weight:700;max-width:300px;line-height:1.35;">${escapeHtml(meta.title.slice(0, 90))}</div>
            <div style="font-size:12px;color:#E9DCCB;">${escapeHtml(reasonText)}</div>
          `;

          const btnRow = document.createElement('div');
          btnRow.style.cssText = 'display:flex;gap:8px;margin-top:4px;';

          const nextBtn = document.createElement('button');
          nextBtn.type = 'button';
          nextBtn.textContent = 'Next Short →';
          nextBtn.style.cssText =
            'background:#FF7417;color:#fff;border:0;border-radius:999px;padding:8px 16px;font-size:12px;font-weight:700;cursor:pointer;';
          nextBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            advanceToNextShort();
          };

          const showBtn = document.createElement('button');
          showBtn.type = 'button';
          showBtn.textContent = 'Show anyway';
          showBtn.style.cssText =
            'background:rgba(255,255,255,0.14);color:#fff;border:1px solid rgba(255,255,255,0.28);border-radius:999px;padding:8px 14px;font-size:12px;font-weight:600;cursor:pointer;';
          showBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            shortEl.dataset.algoBypass = '1';
            shortEl.dataset.algoFilterKey = 'bypass';
            overlay.remove();
            if (video) {
              video.muted = false;
              video.play().catch(() => {});
            }
          };

          if (childBlocksShorts) {
            const homeBtn = document.createElement('button');
            homeBtn.type = 'button';
            homeBtn.textContent = 'Back to Kids Home';
            homeBtn.style.cssText =
              'background:#FF7417;color:#fff;border:0;border-radius:999px;padding:8px 16px;font-size:12px;font-weight:700;cursor:pointer;';
            homeBtn.onclick = (e) => {
              e.preventDefault();
              e.stopPropagation();
              window.location.assign('https://www.youtube.com/');
            };
            btnRow.append(homeBtn);
          } else {
            btnRow.append(nextBtn, showBtn);
            if (evaluation.decision === 'filter' && meta.channel) {
              const allowCreatorBtn = document.createElement('button');
              allowCreatorBtn.type = 'button';
              allowCreatorBtn.textContent = 'Allow creator';
              allowCreatorBtn.style.cssText =
                'background:rgba(255,255,255,0.10);color:#fff;border:1px solid rgba(255,255,255,0.24);border-radius:999px;padding:8px 12px;font-size:12px;font-weight:600;cursor:pointer;';
              allowCreatorBtn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                chrome.runtime.sendMessage({
                  type: 'ALGO_YT_FEEDBACK',
                  feedback: {
                    action: 'allow_similar',
                    title: meta.title,
                    creator: meta.channel,
                  },
                });
                shortEl.dataset.algoBypass = '1';
                shortEl.dataset.algoFilterKey = 'bypass';
                overlay.remove();
                if (video) {
                  video.muted = false;
                  video.play().catch(() => {});
                }
              };
              btnRow.append(allowCreatorBtn);
            }
          }
          overlay.appendChild(btnRow);
          shortEl.appendChild(overlay);
        }

        if (
          filterMode === 'hide' &&
          !strictDetox &&
          (shortEl.hasAttribute('is-active') || isElementMostlyVisible(shortEl))
        ) {
          advanceToNextShort();
        }
      } else if (shortEl.dataset.algoFilterKey !== 'allow') {
        shortEl.querySelector('.algo-filter-overlay')?.remove();
        shortEl.dataset.algoFilterKey = 'allow';
      }
    }
  } finally {
    isMutatingAlgoDom = false;
  }
}

function updateFloatingPill(): void {
  let pill = document.getElementById('algo-floating-pill') as HTMLDivElement | null;
  if (!currentProfile || !youtubeEnabled) {
    if (pill) {
      isMutatingAlgoDom = true;
      pill.remove();
      isMutatingAlgoDom = false;
    }
    return;
  }
  const surfaceLabel = isYouTubeShortsRoute()
    ? `YT Shorts · ${shortsScannedCount} scanned · ${hiddenCount} filtered`
    : hiddenCount > 0
      ? `${hiddenCount} filtered`
      : 'Filtering active';
  const nextKey = `${currentProfile.name}|${surfaceLabel}`;
  if (pill && pill.dataset.algoPillKey === nextKey) return;

  isMutatingAlgoDom = true;
  try {
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'algo-floating-pill';
      pill.style.cssText =
        'position:fixed;bottom:16px;right:16px;z-index:9999;background:#F7F2EC;color:#171717;padding:8px 14px;border-radius:999px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:12px;font-weight:600;box-shadow:0 8px 24px rgba(23,23,23,0.16);display:flex;align-items:center;gap:8px;border:1px solid #E9E4DE;';
      document.body.appendChild(pill);
    }

    pill.dataset.algoPillKey = nextKey;
    pill.innerHTML = '';

    const statusSpan = document.createElement('span');
    statusSpan.style.cssText = 'display:inline-flex;align-items:center;gap:8px;cursor:pointer;';
    statusSpan.title = 'Open ALGO DETOX Control Center';
    statusSpan.innerHTML = `<span style="width:8px;height:8px;border-radius:999px;background:#FF7417;display:inline-block;"></span><span>ALGO DETOX &middot; ${escapeHtml(currentProfile.name)}</span><span style="color:#77716B;">&middot; ${escapeHtml(surfaceLabel)}</span>`;
    statusSpan.onclick = () =>
      window.open(sanitizeSafeUrl(apiBase, 'https://github.com/venu-glitch/ALGO_DETOX'), '_blank', 'noopener,noreferrer');
    pill.appendChild(statusSpan);
  } finally {
    isMutatingAlgoDom = false;
  }
}

function applyFilterToCard(card: HTMLElement): void {
  if (!currentProfile || !youtubeEnabled) {
    card.style.display = '';
    card.style.opacity = '';
    card.style.filter = '';
    card.querySelector('.algo-filter-overlay')?.remove();
    return;
  }
  if (card.dataset.algoBypass === '1') return;

  const meta = extractCardMetadata(card);
  if (!meta) return;

  const { evaluation } = evaluateCardMetadata(currentProfile, meta);
  card.dataset.algoDecision = evaluation.decision;

  const existingOverlay = card.querySelector('.algo-filter-overlay');
  if (existingOverlay) existingOverlay.remove();

  if (evaluation.decision === 'filter') {
    hiddenCount += 1;
    if (filterMode === 'hide') {
      card.style.display = 'none';
    } else {
      card.style.display = '';
      card.style.opacity = '0.16';
      card.style.filter = 'grayscale(100%)';
      card.style.position = 'relative';

      const overlay = document.createElement('div');
      overlay.className = 'algo-filter-overlay';
      overlay.style.cssText =
        'position:absolute;inset:6px;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(15,23,42,0.88);color:#fff;padding:8px 12px;border-radius:10px;font-size:12px;font-family:system-ui,sans-serif;pointer-events:auto;';
      overlay.innerHTML = `<span><strong>ALGO Filtered</strong> (Rank ${Number(evaluation.matched_rule.rank) || 0}): ${escapeHtml(evaluation.matched_rule.matched_value)}</span>`;

      const btn = document.createElement('button');
      btn.textContent = 'Show';
      btn.style.cssText =
        'background:#2563eb;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer;';
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        card.dataset.algoBypass = '1';
        card.style.display = '';
        card.style.opacity = '1';
        card.style.filter = 'none';
        overlay.remove();
      };
      overlay.appendChild(btn);
      card.prepend(overlay);
    }
  } else {
    card.style.display = '';
    card.style.opacity = '1';
    card.style.filter = 'none';
    if (evaluation.decision === 'prioritise' && evaluation.recommended_action === 'highlight') {
      card.style.outline = '2px solid rgba(37, 99, 235, 0.35)';
      card.style.borderRadius = '12px';
    } else {
      card.style.outline = '';
    }
  }
}

function scanPage(): void {
  applyStrictDetoxStyles();
  renderNativeHomeFeed();
  if (!currentProfile) return;
  hiddenCount = 0;
  if (isYouTubeShortsRoute()) {
    scanYouTubeShorts();
  } else if (window.location.pathname !== '/' || !autoSteer || discoveryItems.length === 0) {
    document.querySelectorAll<HTMLElement>(CARD_SELECTORS).forEach(applyFilterToCard);
  }
  updateFloatingPill();
}

// 1. Immediately apply cached rules & feed from chrome.storage.local (zero-flash, works offline)
chrome.storage.local
  .get([
    'activeProfile',
    'activeState',
    'discoveryItems',
    'filterMode',
    'autoSteer',
    'strictDetox',
    'enabledPlatforms',
    'apiBase',
  ])
  .then((data) => {
    if (data.apiBase) apiBase = data.apiBase as string;
    if (data.filterMode === 'dim' || data.filterMode === 'hide') filterMode = data.filterMode;
    autoSteer = data.autoSteer === undefined ? true : Boolean(data.autoSteer);
    strictDetox = Boolean(data.strictDetox);
    const ep = data.enabledPlatforms as { youtube?: boolean } | undefined;
    youtubeEnabled = ep?.youtube !== false;
    if (Array.isArray(data.discoveryItems)) {
      discoveryItems = data.discoveryItems as DiscoveryItem[];
    }
    if (data.activeState) currentState = data.activeState as ActivePreference;
    if (data.activeProfile) {
      currentProfile = data.activeProfile as PreferenceProfile;
    }
    scanPage();
    // 2. Request live sync from unified ALGO URL right away
    chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }).catch(() => {});
  });

// 3. Re-sync automatically whenever user returns to this YouTube tab after changing mode in ALGO URL
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'ALGO_PROFILE_UPDATED') {
    currentProfile = msg.activeProfile as PreferenceProfile | null;
    currentState = (msg.activeState as ActivePreference | null) ?? currentState;
    if (Array.isArray(msg.discoveryItems)) {
      discoveryItems = msg.discoveryItems as DiscoveryItem[];
    }
    if (msg.filterMode === 'dim' || msg.filterMode === 'hide') filterMode = msg.filterMode;
    if (typeof msg.autoSteer === 'boolean') autoSteer = msg.autoSteer;
    if (typeof msg.strictDetox === 'boolean') strictDetox = msg.strictDetox;
    if (msg.enabledPlatforms && typeof msg.enabledPlatforms.youtube === 'boolean') {
      youtubeEnabled = msg.enabledPlatforms.youtube;
    }
    if (msg.apiBase) apiBase = msg.apiBase as string;
    scanPage();
    sendResponse({ ok: true, hiddenCount });
  }
  if (msg?.type === 'ALGO_GET_PAGE_STATS') {
    sendResponse({ hiddenCount });
  }
});

let homeMutationTimer: number | null = null;

const observer = new MutationObserver((mutations) => {
  if (!currentProfile || isMutatingAlgoDom) return;

  // Ignore mutations originating exclusively inside ALGO DETOX's own injected DOM nodes
  const hasExternalMutation = mutations.some((m) => {
    const target = m.target instanceof Element ? m.target : m.target.parentElement;
    return !target?.closest(
      '#algo-floating-pill, #algo-native-home-feed, .algo-short-controls, .algo-filter-overlay',
    );
  });
  if (!hasExternalMutation) return;

  if (isYouTubeShortsRoute()) {
    if (shortsMutationTimer !== null) window.clearTimeout(shortsMutationTimer);
    shortsMutationTimer = window.setTimeout(() => {
      shortsMutationTimer = null;
      scanYouTubeShorts();
      updateFloatingPill();
    }, 250);
    return;
  }
  if (window.location.pathname === '/' && autoSteer && discoveryItems.length > 0) {
    if (homeMutationTimer !== null) window.clearTimeout(homeMutationTimer);
    homeMutationTimer = window.setTimeout(() => {
      homeMutationTimer = null;
      renderNativeHomeFeed();
    }, 250);
    return;
  }
  let changed = false;
  for (const m of mutations) {
    m.addedNodes.forEach((node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.matches(CARD_SELECTORS)) {
        applyFilterToCard(node);
        changed = true;
      } else {
        const nested = node.querySelectorAll<HTMLElement>(CARD_SELECTORS);
        if (nested.length > 0) {
          nested.forEach(applyFilterToCard);
          changed = true;
        }
      }
    });
  }
  if (changed) updateFloatingPill();
});

let shortsScrollTimer: number | null = null;
window.addEventListener(
  'scroll',
  () => {
    if (!isYouTubeShortsRoute() || !currentProfile) return;
    if (shortsScrollTimer !== null) window.clearTimeout(shortsScrollTimer);
    shortsScrollTimer = window.setTimeout(() => {
      scanPage();
    }, 250);
  },
  true,
);

document.addEventListener('yt-navigate-finish', () => {
  scanPage();
});

observer.observe(document.documentElement, { childList: true, subtree: true });
