import { evaluateCardMetadata } from '@algo/preferences';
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

let currentProfile: PreferenceProfile | null = null;
let currentState: ActivePreference | null = null;
let discoveryItems: DiscoveryItem[] = [];
let filterMode: 'hide' | 'dim' = 'hide';
let autoSteer = true;
let strictDetox = false;
let youtubeEnabled = true;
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

  // Hide YouTube's default empty nudge / cluttered home grid only while on Home
  if (!homeStyle) {
    homeStyle = document.createElement('style');
    homeStyle.id = 'algo-home-hide-style';
    homeStyle.textContent = `
      ytd-browse[page-subtype="home"] ytd-rich-grid-renderer > #contents,
      ytd-browse[page-subtype="home"] ytd-feed-nudge-renderer,
      ytm-browse ytm-rich-grid-renderer > .rich-grid-renderer-contents,
      ytm-browse ytm-section-list-renderer > lazy-list {
        display: none !important;
      }
      #algo-native-home-feed {
        width: 100%;
        max-width: 1520px;
        margin: 0 auto;
        padding: 16px 24px 80px 24px;
        box-sizing: border-box;
        font-family: "Roboto", "Arial", sans-serif;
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

  const host =
    document.querySelector('ytd-browse[page-subtype="home"] ytd-rich-grid-renderer') ||
    document.querySelector('ytd-browse[page-subtype="home"] #primary') ||
    document.querySelector('ytd-browse[page-subtype="home"]') ||
    document.querySelector('ytm-browse ytm-rich-grid-renderer') ||
    document.querySelector('ytm-browse .tab-content') ||
    document.querySelector('ytm-browse');
  if (!host) return;

  const dark = isYouTubeDarkMode();
  const textColor = dark ? '#f1f1f1' : '#0f0f0f';
  const mutedBg = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';

  const renderKey = `${currentProfile!.profile_id}:${currentState?.version ?? 0}:${discoveryItems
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
  left.innerHTML = `
    <span style="display:inline-flex;align-items:center;gap:6px;background:${dark ? '#fff' : '#0f0f0f'};color:${dark ? '#0f0f0f' : '#fff'};padding:6px 12px;border-radius:8px;font-size:13px;font-weight:600;">
      <span style="width:7px;height:7px;border-radius:999px;background:#10b981;display:inline-block;"></span>
      ${currentProfile!.name}
    </span>
    <span style="background:${mutedBg};padding:6px 12px;border-radius:8px;font-size:13px;font-weight:500;">
      ${lang} &bull; ${place}
    </span>
  `;
  header.appendChild(left);

  const right = document.createElement('div');
  right.style.cssText = 'display:flex;align-items:center;gap:8px;';
  const openAlgoBtn = document.createElement('button');
  openAlgoBtn.textContent = 'Tune in ALGO ↗';
  openAlgoBtn.style.cssText = `border:none;background:${mutedBg};color:${textColor};padding:6px 12px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;`;
  openAlgoBtn.onclick = () => window.open(apiBase, '_blank');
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
    thumbWrap.innerHTML = `
      <img class="algo-yt-thumb" src="${item.thumbnail_url}" alt="" loading="lazy" />
      <span class="algo-yt-duration">${item.duration || ''}</span>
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
    metaEl.innerHTML = `<span>${item.channel}</span><span style="font-size:11px;opacity:0.8;">${scoreTag}</span>`;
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

function updateFloatingPill(): void {
  let pill = document.getElementById('algo-floating-pill') as HTMLDivElement | null;
  if (!currentProfile || !youtubeEnabled) {
    pill?.remove();
    return;
  }
  if (!pill) {
    pill = document.createElement('div');
    pill.id = 'algo-floating-pill';
    pill.style.cssText =
      'position:fixed;bottom:16px;right:16px;z-index:9999;background:#F7F2EC;color:#171717;padding:8px 14px;border-radius:999px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:12px;font-weight:600;box-shadow:0 8px 24px rgba(23,23,23,0.16);display:flex;align-items:center;gap:8px;border:1px solid #E9E4DE;';
    document.body.appendChild(pill);
  }

  const label = hiddenCount > 0 ? `${hiddenCount} filtered` : 'Filtering active';
  pill.innerHTML = '';

  const statusSpan = document.createElement('span');
  statusSpan.style.cssText = 'display:inline-flex;align-items:center;gap:8px;cursor:pointer;';
  statusSpan.title = 'Open ALGO Control Center';
  statusSpan.innerHTML = `<span style="width:8px;height:8px;border-radius:999px;background:#FF7417;display:inline-block;"></span><span>ALGO &middot; ${currentProfile.name}</span><span style="color:#77716B;">&middot; ${label}</span>`;
  statusSpan.onclick = () => window.open(apiBase, '_blank');
  pill.appendChild(statusSpan);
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
      overlay.innerHTML = `<span><strong>ALGO Filtered</strong> (Rank ${evaluation.matched_rule.rank}): ${evaluation.matched_rule.matched_value}</span>`;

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
  if (window.location.pathname !== '/' || !autoSteer || discoveryItems.length === 0) {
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

const observer = new MutationObserver((mutations) => {
  if (!currentProfile) return;
  if (window.location.pathname === '/' && autoSteer && discoveryItems.length > 0) {
    renderNativeHomeFeed();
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

document.addEventListener('yt-navigate-finish', () => {
  scanPage();
});

observer.observe(document.documentElement, { childList: true, subtree: true });
