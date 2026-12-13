import { evaluateCardMetadata } from '@algo/preferences';
import type { PreferenceProfile } from '@algo/shared';

const CARD_SELECTORS = [
  'ytd-rich-item-renderer',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
].join(', ');

let currentProfile: PreferenceProfile | null = null;
let filteredCount = 0;

function extractCardMetadata(card: Element): { title: string; channel?: string } | null {
  const titleEl = card.querySelector('#video-title, a#video-title-link, span#video-title');
  const title = titleEl?.textContent?.trim();
  if (!title) return null;
  const channelEl = card.querySelector('ytd-channel-name a, #channel-name a, #text.ytd-channel-name');
  const channel = channelEl?.textContent?.trim() || undefined;
  return { title, channel };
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
    filteredCount += 1;
    card.style.opacity = '0.16';
    card.style.filter = 'grayscale(100%)';
    card.style.transition = 'opacity 120ms ease';

    const overlay = document.createElement('div');
    overlay.className = 'algo-filter-overlay';
    overlay.style.cssText =
      'font-size:11px;background:#0f172a;color:#fff;padding:4px 8px;border-radius:6px;margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;gap:8px;';
    overlay.innerHTML = `<span>ALGO hid: ${evaluation.matched_rule.explanation}</span>`;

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
  } else {
    card.style.opacity = '1';
    card.style.filter = 'none';
  }
}

function scanPage(): void {
  if (!currentProfile) return;
  filteredCount = 0;
  const cards = document.querySelectorAll<HTMLElement>(CARD_SELECTORS);
  cards.forEach((card) => applyFilterToCard(card));
}

// Load cached profile immediately from chrome.storage.local for offline / zero-flash filtering
chrome.storage.local.get(['activeProfile']).then((data) => {
  if (data.activeProfile) {
    currentProfile = data.activeProfile as PreferenceProfile;
    scanPage();
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'ALGO_PROFILE_UPDATED') {
    currentProfile = msg.activeProfile as PreferenceProfile | null;
    scanPage();
    sendResponse({ ok: true, filteredCount });
  }
  if (msg?.type === 'ALGO_GET_PAGE_STATS') {
    sendResponse({ filteredCount });
  }
});

const observer = new MutationObserver((mutations) => {
  if (!currentProfile) return;
  for (const m of mutations) {
    m.addedNodes.forEach((node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.matches(CARD_SELECTORS)) {
        applyFilterToCard(node);
      } else {
        node.querySelectorAll<HTMLElement>(CARD_SELECTORS).forEach(applyFilterToCard);
      }
    });
  }
});

observer.observe(document.documentElement, { childList: true, subtree: true });
