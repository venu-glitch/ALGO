import { evaluateCardMetadata } from '@algo/preferences';
import type { ActivePreference, PreferenceProfile } from '@algo/shared';

const CARD_SELECTORS = [
  'ytd-rich-item-renderer',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-reel-item-renderer',
  'ytm-shorts-lockup-view-model',
].join(', ');

let currentProfile: PreferenceProfile | null = null;
let currentState: ActivePreference | null = null;
let filterMode: 'hide' | 'dim' = 'hide';
let autoSteer = true;
let strictDetox = false;
let apiBase = 'https://algo--u6uudcs2.preview.devinapps.com';
let hiddenCount = 0;

function applyStrictDetoxStyles(): void {
  const existing = document.getElementById('algo-detox-style');
  if (!strictDetox) {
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
    #related {
      display: none !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

const CATEGORY_SEARCH_TERMS: Record<string, string> = {
  comedy: 'standup comedy funny',
  drama: 'drama web series short film',
  romcoms: 'romcom romantic comedy',
  sitcoms: 'sitcom comedy episodes',
  learning: 'science coding tutorial',
  technology: 'tech software engineering',
  travel: 'travel vlog documentary',
  music: 'music live performance',
  motivation: 'motivation productivity',
  spiritual: 'meditation calm mindfulness',
  wellness: 'health fitness wellness',
  finance: 'personal finance investing',
  sports: 'sports highlights',
  gaming: 'gaming gameplay',
  cooking: 'cooking recipes',
  news: 'world documentary',
  entertainment: 'entertainment highlights',
  politics: 'political satire',
};

function buildYouTubeQueryForProfile(profile: PreferenceProfile): string {
  const weighted = Object.entries(profile.weights || {})
    .filter(([, w]) => typeof w === 'number' && w > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([cat]) => cat);

  const subcats = profile.include_rules?.subcategories || [];
  const cats =
    weighted.length > 0
      ? weighted
      : subcats.length > 0
        ? subcats
        : profile.include_rules?.categories || [];

  let genreQuery = profile.name;
  if (cats.length > 0) {
    genreQuery = cats
      .slice(0, 2)
      .map((c: string) => CATEGORY_SEARCH_TERMS[c.toLowerCase()] || c.replace(/_/g, ' '))
      .join(' ');
  } else if (profile.include_rules?.keywords && profile.include_rules.keywords.length > 0) {
    genreQuery = profile.include_rules.keywords.slice(0, 3).join(' ');
  }

  const rawLang = profile.languages?.[0]?.trim() || '';
  const lang =
    rawLang.toLowerCase() === 'any'
      ? ''
      : rawLang.toLowerCase() === 'en'
        ? 'English'
        : rawLang;
  const rawPlace = profile.geography?.[0]?.trim() || '';
  const place = rawPlace.toLowerCase() === 'global' ? '' : rawPlace;

  return [lang, place, genreQuery].filter(Boolean).join(' ').trim();
}

function steerYouTubeToProfile(profile: PreferenceProfile, force = false): void {
  const path = window.location.pathname;
  const isWatchingVideo = path.startsWith('/watch') || path.startsWith('/shorts/');
  if (!force && isWatchingVideo) return;

  const query = buildYouTubeQueryForProfile(profile);
  const currentParams = new URLSearchParams(window.location.search);
  if (
    !force &&
    path === '/results' &&
    currentParams.get('algo_mode') === profile.profile_id &&
    currentParams.get('search_query') === query
  ) {
    return;
  }

  try {
    sessionStorage.setItem('algo_last_steered_profile', profile.profile_id);
  } catch {
    // ignore storage errors
  }

  const targetUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    query,
  )}&algo_mode=${encodeURIComponent(profile.profile_id)}`;
  window.location.assign(targetUrl);
}

function maybeSteerEmptyHome(): void {
  if (!currentProfile || !autoSteer) return;
  if (window.location.pathname !== '/') return;
  const hasEmptyNudge = Boolean(document.querySelector('ytd-feed-nudge-renderer'));
  const hasCards = document.querySelectorAll(CARD_SELECTORS).length > 0;
  if (hasEmptyNudge && !hasCards) {
    const last = sessionStorage.getItem('algo_last_steered_profile');
    if (last !== currentProfile.profile_id) {
      steerYouTubeToProfile(currentProfile, false);
    }
  }
}

function extractCardMetadata(card: Element): { title: string; channel?: string } | null {
  const titleEl = card.querySelector(
    '#video-title, a#video-title-link, span#video-title, h3 a, .shortsLockupViewModelHostMetadataTitle',
  );
  const title = titleEl?.textContent?.trim();
  if (!title) return null;
  const channelEl = card.querySelector(
    'ytd-channel-name a, #channel-name a, #text.ytd-channel-name',
  );
  const channel = channelEl?.textContent?.trim() || undefined;
  return { title, channel };
}

function updateFloatingPill(): void {
  let pill = document.getElementById('algo-live-pill');
  if (!currentProfile) {
    pill?.remove();
    return;
  }
  if (!pill) {
    pill = document.createElement('div');
    pill.id = 'algo-live-pill';
    pill.style.cssText =
      'position:fixed;bottom:16px;right:16px;z-index:99999;background:#0f172a;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:12px;padding:8px 12px;border-radius:999px;box-shadow:0 8px 24px rgba(15,23,42,0.35);display:flex;align-items:center;gap:8px;border:1px solid #334155;';
    document.body.appendChild(pill);
  }
  const version = currentState?.version ?? 1;
  pill.innerHTML = `
    <span style="width:8px;height:8px;border-radius:50%;background:#10b981;display:inline-block;"></span>
    <span><strong>ALGO</strong>: ${currentProfile.name} (v${version}) &bull; ${hiddenCount} ${filterMode === 'hide' ? 'hidden' : 'dimmed'}</span>
    <button id="algo-pill-load-feed" style="background:#2563eb;color:#fff;border:0;border-radius:999px;padding:3px 8px;font-size:11px;font-weight:600;cursor:pointer;">Load Feed</button>
    <a href="${apiBase}" target="_blank" rel="noopener" style="color:#60a5fa;text-decoration:none;font-weight:600;">Switch &nearr;</a>
  `;
  const loadBtn = pill.querySelector('#algo-pill-load-feed') as HTMLButtonElement | null;
  if (loadBtn) {
    loadBtn.onclick = () => {
      if (currentProfile) steerYouTubeToProfile(currentProfile, true);
    };
  }
}

function applyFilterToCard(card: HTMLElement): void {
  if (!currentProfile) return;
  if (card.dataset.algoOverride === 'show') return;

  const meta = extractCardMetadata(card);
  if (!meta) return;

  const { evaluation } = evaluateCardMetadata(currentProfile, meta);
  card.dataset.algoDecision = evaluation.decision;

  const existingBadge = card.querySelector('.algo-filter-overlay');
  if (existingBadge) existingBadge.remove();

  if (evaluation.decision === 'filter') {
    hiddenCount += 1;
    if (filterMode === 'hide') {
      card.style.display = 'none';
    } else {
      card.style.display = '';
      card.style.opacity = '0.18';
      card.style.filter = 'grayscale(100%)';
      card.style.transition = 'opacity 120ms ease';

      const overlay = document.createElement('div');
      overlay.className = 'algo-filter-overlay';
      overlay.style.cssText =
        'font-size:11px;background:#0f172a;color:#fff;padding:4px 8px;border-radius:6px;margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;gap:8px;';
      overlay.innerHTML = `<span>ALGO: ${evaluation.matched_rule.explanation}</span>`;

      const btn = document.createElement('button');
      btn.textContent = 'Show';
      btn.style.cssText =
        'background:#2563eb;color:#fff;border:0;border-radius:4px;padding:2px 6px;font-size:10px;cursor:pointer;';
      btn.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        card.dataset.algoOverride = 'show';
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
  if (!currentProfile) return;
  hiddenCount = 0;
  document.querySelectorAll<HTMLElement>(CARD_SELECTORS).forEach(applyFilterToCard);
  updateFloatingPill();
  maybeSteerEmptyHome();
}

// 1. Immediately apply cached rules from chrome.storage.local (zero-flash, works offline)
chrome.storage.local
  .get(['activeProfile', 'activeState', 'filterMode', 'autoSteer', 'strictDetox', 'apiBase'])
  .then((data) => {
    if (data.apiBase) apiBase = data.apiBase as string;
    if (data.filterMode === 'dim' || data.filterMode === 'hide') filterMode = data.filterMode;
    autoSteer = data.autoSteer === undefined ? true : Boolean(data.autoSteer);
    strictDetox = Boolean(data.strictDetox);
    applyStrictDetoxStyles();
    if (data.activeState) currentState = data.activeState as ActivePreference;
    if (data.activeProfile) {
      currentProfile = data.activeProfile as PreferenceProfile;
      scanPage();
    }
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
    const prevId = currentProfile?.profile_id ?? null;
    currentProfile = msg.activeProfile as PreferenceProfile | null;
    currentState = (msg.activeState as ActivePreference | null) ?? currentState;
    if (msg.filterMode === 'dim' || msg.filterMode === 'hide') filterMode = msg.filterMode;
    if (typeof msg.autoSteer === 'boolean') autoSteer = msg.autoSteer;
    if (typeof msg.strictDetox === 'boolean') strictDetox = msg.strictDetox;
    if (msg.apiBase) apiBase = msg.apiBase as string;
    scanPage();
    const shouldSteer =
      Boolean(currentProfile) &&
      (Boolean(msg.steerNow) || (autoSteer && currentProfile!.profile_id !== prevId));
    if (shouldSteer && currentProfile) {
      steerYouTubeToProfile(currentProfile, Boolean(msg.steerNow));
    }
    sendResponse({ ok: true, hiddenCount });
  }
  if (msg?.type === 'ALGO_GET_PAGE_STATS') {
    sendResponse({ hiddenCount });
  }
});

const observer = new MutationObserver((mutations) => {
  if (!currentProfile) return;
  let changed = false;
  let sawNudge = false;
  for (const m of mutations) {
    m.addedNodes.forEach((node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.tagName === 'YTD-FEED-NUDGE-RENDERER' || node.querySelector('ytd-feed-nudge-renderer')) {
        sawNudge = true;
      }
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
  if (sawNudge) maybeSteerEmptyHome();
});

document.addEventListener('yt-navigate-finish', () => {
  scanPage();
});

observer.observe(document.documentElement, { childList: true, subtree: true });
