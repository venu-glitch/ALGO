import {
  CHILD_SAFE_TIER_META,
  DEFAULT_RANKING_MODE,
  RANKING_MODE_PRESETS,
} from '@algo/preferences';
import type {
  ActivePreference,
  ChildSafeAgeTier,
  PreferenceProfile,
  RankingMode,
} from '@algo/shared';
import {
  AVOID_TOPIC_PRESETS,
  LANGUAGE_OPTIONS,
  NETFLIX_GENRE_PRESETS,
  PLACE_OPTIONS,
  type TemporaryTimerState,
} from './starter-profiles';

interface PageContext {
  platform: 'youtube' | 'instagram' | 'facebook' | 'tiktok' | null;
  supported: boolean;
  scriptReady: boolean;
  filteredCount: number | null;
}

const bodyEl = document.getElementById('popupBody')!;
const footerEl = document.getElementById('popupFooter')!;

let activeTab: 'control' | 'connections' = 'control';
let showProfileDrawer = false;
let showAddInclude = false;
let showAddAvoid = false;
let showPasteSync = false;
let isBusy = false;
let toastText = '';
let toastTimer: number | null = null;
let countdownInterval: number | null = null;

let pageCtx: PageContext = {
  platform: null,
  supported: false,
  scriptReady: false,
  filteredCount: null,
};

function showToast(msg: string): void {
  toastText = msg;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastText = '';
    const el = document.getElementById('algoToast');
    if (el) el.remove();
  }, 2400);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function titleCaseTopic(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

async function detectCurrentTabContext(): Promise<PageContext> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = (tab?.url || '').toLowerCase();
    let platform: PageContext['platform'] = null;
    if (url.includes('youtube.com')) platform = 'youtube';
    else if (url.includes('instagram.com')) platform = 'instagram';
    else if (url.includes('facebook.com')) platform = 'facebook';
    else if (url.includes('tiktok.com')) platform = 'tiktok';

    if (!platform || !tab?.id) {
      return { platform: null, supported: false, scriptReady: false, filteredCount: null };
    }

    let scriptReady = false;
    let filteredCount: number | null = null;
    try {
      const stats = await chrome.tabs.sendMessage(tab.id, { type: 'ALGO_GET_PAGE_STATS' });
      if (stats) {
        scriptReady = true;
        if (typeof stats.hiddenCount === 'number') filteredCount = stats.hiddenCount;
      }
    } catch {
      // content script not injected or tab needs reload
    }
    return { platform, supported: true, scriptReady, filteredCount };
  } catch {
    return { platform: null, supported: false, scriptReady: false, filteredCount: null };
  }
}

async function render(): Promise<void> {
  if (countdownInterval !== null) {
    window.clearInterval(countdownInterval);
    countdownInterval = null;
  }

  const data = await chrome.storage.local.get([
    'apiBase',
    'activeProfile',
    'activeState',
    'profiles',
    'rankingMode',
    'exploreRatio',
    'onboardingDone',
    'filterMode',
    'autoSteer',
    'strictDetox',
    'enabledPlatforms',
    'tempTimer',
  ]);

  const activeProfile = data.activeProfile as PreferenceProfile | null;
  const activeState = data.activeState as ActivePreference | null;
  const profiles = (data.profiles as PreferenceProfile[]) || [];
  const filterMode = (data.filterMode as 'hide' | 'dim') || 'hide';
  const autoSteer = data.autoSteer === undefined ? true : Boolean(data.autoSteer);
  const strictDetox = Boolean(data.strictDetox);
  const rankingMode: RankingMode =
    data.rankingMode === 'focused' ||
    data.rankingMode === 'balanced' ||
    data.rankingMode === 'diverse'
      ? data.rankingMode
      : DEFAULT_RANKING_MODE;
  const exploreRatio =
    typeof data.exploreRatio === 'number'
      ? data.exploreRatio
      : RANKING_MODE_PRESETS[rankingMode].exploreRatio;
  const onboardingDone = data.onboardingDone !== false;
  const tempTimer = (data.tempTimer as TemporaryTimerState | null) || null;
  const enabledPlatforms = {
    youtube: true,
    instagram: true,
    facebook: true,
    tiktok: true,
    ...((data.enabledPlatforms as Record<string, boolean>) || {}),
  };

  if (!activeProfile) {
    chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => render());
    return;
  }

  const langValue = activeProfile.languages?.[0] || 'Any';
  const placeValue = activeProfile.geography?.[0] || 'Global';
  const includeTopics = Array.from(
    new Set(
      (activeProfile.include_rules?.subcategories || []).length > 0
        ? activeProfile.include_rules.subcategories
        : activeProfile.include_rules?.keywords || [],
    ),
  );
  const avoidTopics = Array.from(
    new Set([
      ...(activeProfile.exclude_rules?.categories || []),
      ...(activeProfile.exclude_rules?.keywords || []),
    ]),
  );

  const childSafeAge: ChildSafeAgeTier = activeProfile.child_safe_age || 'off';
  const blockAiContent = Boolean(activeProfile.block_ai_content);
  const childSafeOpts = (['off', 'kids_4_7', 'kids_8_12', 'teen_13_16'] as ChildSafeAgeTier[])
    .map(
      (tier) =>
        `<option value="${tier}" ${tier === childSafeAge ? 'selected' : ''}>${tier === 'off' ? 'Family Filter: Off' : escapeHtml(CHILD_SAFE_TIER_META[tier].label)}</option>`,
    )
    .join('');

  const summaryParts = [
    langValue !== 'Any' ? langValue : null,
    placeValue !== 'Global' ? placeValue : null,
    childSafeAge !== 'off' ? `Family: ${CHILD_SAFE_TIER_META[childSafeAge].shortLabel}` : null,
    blockAiContent ? 'AI-Label Filter' : null,
    ...includeTopics.slice(0, 2).map(titleCaseTopic),
  ].filter(Boolean);
  const topicSummary = summaryParts.length > 0 ? summaryParts.join(' · ') : 'No topics selected yet';

  // Truthful status language per Design Prompt §2
  let statusDot = 'muted';
  let statusLabel = 'Preferences saved';
  if (isBusy) {
    statusDot = 'warning';
    statusLabel = 'Updating live feed…';
  } else if (pageCtx.supported && pageCtx.platform) {
    if (!enabledPlatforms[pageCtx.platform]) {
      statusDot = 'muted';
      statusLabel = `Paused on ${titleCaseTopic(pageCtx.platform)}`;
    } else if (pageCtx.scriptReady) {
      statusDot = 'success';
      statusLabel =
        pageCtx.filteredCount !== null && pageCtx.filteredCount > 0
          ? `Filtering active on this page · ${pageCtx.filteredCount} filtered`
          : 'Filtering active on this page';
    } else {
      statusDot = 'warning';
      statusLabel = 'Preferences saved · Reload tab to activate';
    }
  } else {
    statusDot = 'muted';
    statusLabel = 'Preferences saved · Open YouTube Home or Shorts (Chrome MVP)';
  }

  const toastHtml = toastText
    ? `<div id="algoToast" class="algo-toast" role="status" aria-live="polite">${escapeHtml(toastText)}</div>`
    : '';

  const reloadBtnHtml =
    pageCtx.supported && !pageCtx.scriptReady && !isBusy
      ? `<button type="button" id="reloadTabBtn" style="margin-left:auto;border:1px solid var(--algo-border);background:#fff;color:var(--algo-orange);font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;cursor:pointer;">Reload tab</button>`
      : pageCtx.platform === 'youtube' && !isBusy
        ? `<button type="button" id="quickPauseYtBtn" style="margin-left:auto;border:1px solid var(--algo-border);background:#fff;color:var(--algo-text);font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;cursor:pointer;">${enabledPlatforms.youtube ? 'Pause' : 'Resume'}</button>`
        : '';

  const onboardingHtml = !onboardingDone
    ? `
      <section class="algo-card-white" aria-label="Quick setup" style="border-color:var(--algo-orange);">
        <div class="section-head" style="margin-bottom:6px;">
          <span class="section-title">Quick Setup (30 sec)</span>
          <button type="button" id="skipOnboardingBtn" style="border:0;background:transparent;color:var(--algo-muted);font-size:11px;font-weight:600;cursor:pointer;text-decoration:underline;">Skip</button>
        </div>
        <div style="font-size:11px;color:var(--algo-muted);margin-bottom:8px;">Pick your language, region, and starting feed style. Advanced rules live in Manager.</div>
        <div class="grid-2" style="margin-bottom:8px;">
          <select id="onboardLang" class="algo-select" aria-label="Setup language">
            ${['English', 'Telugu', 'Hindi', 'Any'].map((l) => `<option value="${l}" ${l === langValue ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
          <select id="onboardPlace" class="algo-select" aria-label="Setup region">
            ${['Global', 'India', 'Hyderabad', 'Mumbai', 'USA', 'UK'].map((p) => `<option value="${p}" ${p === placeValue ? 'selected' : ''}>${p}</option>`).join('')}
          </select>
        </div>
        <select id="onboardIntent" class="algo-select" aria-label="Setup starting profile" style="width:100%;margin-bottom:8px;">
          ${profiles.slice(0, 6).map((p) => `<option value="${escapeHtml(p.profile_id)}" ${p.profile_id === activeProfile.profile_id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
        </select>
        <button type="button" id="completeOnboardingBtn" class="algo-btn algo-btn-primary" style="width:100%;padding:8px;font-size:12px;">Activate My Feed</button>
      </section>
    `
    : '';

  const activeCardHtml = `
    <section class="algo-card" aria-label="Active profile" style="display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;align-items:flex-start;gap:12px;">
        <div class="profile-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
          </svg>
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:11px;font-weight:600;color:var(--algo-muted);text-transform:uppercase;letter-spacing:0.04em;">Active profile</div>
          <div style="font-size:16px;font-weight:700;color:var(--algo-text);margin-top:1px;">${escapeHtml(activeProfile.name)}</div>
          <div style="font-size:12px;color:var(--algo-muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(topicSummary)}</div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:7px;font-size:11px;font-weight:600;color:var(--algo-text);">
            <span class="algo-status-dot ${statusDot}" aria-hidden="true"></span>
            <span>${escapeHtml(statusLabel)}</span>
            ${reloadBtnHtml}
          </div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;padding-top:9px;border-top:1px solid var(--algo-divider);">
        <select id="childSafeSelect" class="algo-select" aria-label="Family Filter (metadata-based)" style="flex:1;padding:6px 8px;font-size:12px;font-weight:600;background:#fff;border-color:${childSafeAge !== 'off' ? 'var(--algo-orange)' : 'var(--algo-border)'};">${childSafeOpts}</select>
        <button type="button" id="blockAiBtn" aria-pressed="${blockAiContent}" title="Metadata filter for AI labels & AI-slop keywords (unlabelled AI can pass; videos discussing AI can be filtered)" style="flex-shrink:0;padding:6px 10px;border-radius:10px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${blockAiContent ? 'var(--algo-orange)' : 'var(--algo-border)'};background:${blockAiContent ? 'var(--algo-orange)' : '#fff'};color:${blockAiContent ? '#fff' : 'var(--algo-text)'};">AI-Label ${blockAiContent ? 'ON' : 'OFF'}</button>
      </div>
      <div style="font-size:10.5px;line-height:1.35;color:var(--algo-muted);">
        Metadata-based aid only — does not replace YouTube Kids, OS parental controls, or adult supervision. Unlabelled AI can pass; discussions about AI may be filtered.
      </div>
    </section>
  `;

  const segmentedHtml = `
    <nav class="algo-segmented" role="tablist" aria-label="Popup sections">
      <button id="tabControl" class="algo-seg-btn ${activeTab === 'control' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'control'}">Control</button>
      <button id="tabConnections" class="algo-seg-btn ${activeTab === 'connections' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'connections'}">Connections</button>
    </nav>
  `;

  let tabContentHtml = '';

  if (activeTab === 'control') {
    const langOpts = LANGUAGE_OPTIONS.map(
      (l) => `<option value="${l}" ${l === langValue ? 'selected' : ''}>${l}</option>`,
    ).join('');
    const placeOpts = PLACE_OPTIONS.map(
      (p) => `<option value="${p}" ${p === placeValue ? 'selected' : ''}>${p}</option>`,
    ).join('');

    const includeChipsHtml =
      includeTopics.length > 0
        ? includeTopics
            .map(
              (t) => `
          <span class="algo-chip include">
            <span>${escapeHtml(titleCaseTopic(t))}</span>
            <button type="button" class="algo-chip-remove" data-remove-include="${escapeHtml(t)}" aria-label="Remove ${escapeHtml(titleCaseTopic(t))}">&times;</button>
          </span>`,
            )
            .join('')
        : `<span class="algo-muted">No include topics yet</span>`;

    const avoidChipsHtml =
      avoidTopics.length > 0
        ? avoidTopics
            .map(
              (t) => `
          <span class="algo-chip avoid">
            <span>${escapeHtml(titleCaseTopic(t))}</span>
            <button type="button" class="algo-chip-remove" data-remove-avoid="${escapeHtml(t)}" aria-label="Remove ${escapeHtml(titleCaseTopic(t))}">&times;</button>
          </span>`,
            )
            .join('')
        : `<span class="algo-muted">No avoid rules yet</span>`;

    const addIncludePopover = showAddInclude
      ? `
        <div class="add-popover">
          <div class="algo-chips" style="margin-bottom:6px;">
            ${NETFLIX_GENRE_PRESETS.filter(
              (g) => !includeTopics.some((t) => t.toLowerCase() === g.toLowerCase().replace(/\s+/g, '_')),
            )
              .slice(0, 8)
              .map(
                (g) =>
                  `<button type="button" class="algo-chip-add" data-add-include-preset="${escapeHtml(g)}">+ ${escapeHtml(g)}</button>`,
              )
              .join('')}
          </div>
          <div style="display:flex;gap:6px;">
            <input id="customIncludeInput" class="algo-input" placeholder="Custom genre or keyword…" />
            <button id="customIncludeBtn" class="algo-btn algo-btn-primary" style="padding:6px 10px;font-size:12px;">Add</button>
          </div>
        </div>
      `
      : '';

    const addAvoidPopover = showAddAvoid
      ? `
        <div class="add-popover">
          <div class="algo-chips" style="margin-bottom:6px;">
            ${AVOID_TOPIC_PRESETS.filter(
              (g) => !avoidTopics.some((t) => t.toLowerCase() === g.toLowerCase()),
            )
              .slice(0, 6)
              .map(
                (g) =>
                  `<button type="button" class="algo-chip-add" data-add-avoid-preset="${escapeHtml(g)}">+ ${escapeHtml(g)}</button>`,
              )
              .join('')}
          </div>
          <div style="display:flex;gap:6px;">
            <input id="customAvoidInput" class="algo-input" placeholder="Keyword or topic to avoid…" />
            <button id="customAvoidBtn" class="algo-btn algo-btn-secondary" style="padding:6px 10px;font-size:12px;">Add</button>
          </div>
        </div>
      `
      : '';

    // Temporary Mode Card — truthful: only shows countdown when genuinely active
    let tempCardHtml = '';
    if (tempTimer?.active) {
      const remMs = tempTimer.paused
        ? tempTimer.remainingMs
        : Math.max(0, (tempTimer.endsAt || Date.now()) - Date.now());
      const pct = Math.max(
        0,
        Math.min(100, (remMs / (tempTimer.durationMin * 60 * 1000)) * 100),
      );
      tempCardHtml = `
        <section class="algo-card" aria-label="Temporary mode">
          <div class="section-head" style="margin-bottom:2px;">
            <span class="section-title">Temporary: ${escapeHtml(tempTimer.modeName)}</span>
            <span id="tempCountdown" style="font-size:12px;font-weight:700;color:var(--algo-orange);">${tempTimer.paused ? 'Paused · ' : ''}${formatRemaining(remMs)}</span>
          </div>
          <div class="progress-track"><div id="tempProgress" class="progress-fill" style="width:${pct.toFixed(1)}%;"></div></div>
          <div class="grid-2" style="margin-top:6px;">
            <button id="tempPauseBtn" class="algo-btn algo-btn-secondary" style="padding:6px 10px;font-size:12px;">${tempTimer.paused ? 'Resume' : 'Pause'}</button>
            <button id="tempEndBtn" class="algo-btn algo-btn-ghost" style="padding:6px 10px;font-size:12px;">End early</button>
          </div>
        </section>
      `;
    } else {
      tempCardHtml = `
        <section class="algo-card" aria-label="Temporary mode">
          <div class="section-head" style="margin-bottom:6px;">
            <span class="section-title">Temporary mode</span>
            <span class="section-helper">Auto-restores after timer</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
            <button type="button" class="algo-btn algo-btn-secondary" data-start-temp="15" style="padding:6px;font-size:12px;">15 min</button>
            <button type="button" class="algo-btn algo-btn-secondary" data-start-temp="30" style="padding:6px;font-size:12px;">30 min</button>
            <button type="button" class="algo-btn algo-btn-secondary" data-start-temp="60" style="padding:6px;font-size:12px;">60 min</button>
          </div>
        </section>
      `;
    }

    tabContentHtml = `
      <section class="algo-card-white" aria-label="Language and region">
        <div class="section-head">
          <span class="section-title">Language &amp; Region</span>
          <span class="section-helper">Reshapes feed live</span>
        </div>
        <div class="grid-2">
          <div>
            <label for="langSelect" class="section-helper" style="display:block;margin-bottom:3px;">Language</label>
            <select id="langSelect" class="algo-select">${langOpts}</select>
          </div>
          <div>
            <label for="placeSelect" class="section-helper" style="display:block;margin-bottom:3px;">Region</label>
            <select id="placeSelect" class="algo-select">${placeOpts}</select>
          </div>
        </div>
      </section>

      <section class="algo-card-white" aria-label="Include topics">
        <div class="section-head">
          <span class="section-title">Include</span>
          <span class="section-helper">See more of</span>
        </div>
        <div class="algo-chips">
          ${includeChipsHtml}
          <button type="button" id="toggleAddIncludeBtn" class="algo-chip-add">+ Add genre</button>
        </div>
        ${addIncludePopover}
      </section>

      <section class="algo-card-white" aria-label="Avoid topics">
        <div class="section-head">
          <span class="section-title">Avoid</span>
          <span class="section-helper">See less of</span>
        </div>
        <div class="algo-chips">
          ${avoidChipsHtml}
          <button type="button" id="toggleAddAvoidBtn" class="algo-chip-add">+ Add topic</button>
        </div>
        ${addAvoidPopover}
      </section>

      ${tempCardHtml}
    `;
  } else {
    const platforms: Array<{
      key: 'youtube' | 'instagram' | 'facebook' | 'tiktok';
      name: string;
      note: string;
      experimental?: boolean;
    }> = [
      { key: 'youtube', name: 'YouTube (Web)', note: 'Supported MVP · Home & Shorts' },
      {
        key: 'instagram',
        name: 'Instagram (Web)',
        note: 'Experimental · not active in Chrome MVP',
        experimental: true,
      },
      {
        key: 'facebook',
        name: 'Facebook (Web)',
        note: 'Experimental · not active in Chrome MVP',
        experimental: true,
      },
      {
        key: 'tiktok',
        name: 'TikTok (Web)',
        note: 'Experimental · not active in Chrome MVP',
        experimental: true,
      },
    ];

    const platformRowsHtml = platforms
      .map((p) => {
        const on = !p.experimental && enabledPlatforms[p.key];
        const isCurrent = pageCtx.platform === p.key;
        const statusText = p.experimental
          ? p.note
          : !on
            ? 'Paused'
            : isCurrent && pageCtx.scriptReady
              ? 'Filtering active on this page'
              : isCurrent
                ? 'Reload tab to activate'
                : p.note;
        const dotClass =
          p.experimental || !on
            ? 'muted'
            : isCurrent && pageCtx.scriptReady
              ? 'success'
              : isCurrent
                ? 'warning'
                : 'muted';
        return `
          <div class="platform-row">
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:600;color:var(--algo-text);">${p.name}</div>
              <div style="display:flex;align-items:center;gap:5px;font-size:11px;color:var(--algo-muted);margin-top:2px;">
                <span class="algo-status-dot ${dotClass}" aria-hidden="true"></span>
                <span>${statusText}</span>
              </div>
            </div>
            ${
              p.experimental
                ? `<span style="font-size:10px;font-weight:700;color:var(--algo-muted);border:1px solid var(--algo-border);border-radius:999px;padding:3px 8px;">Experimental</span>`
                : `<button type="button" class="algo-toggle" role="switch" aria-checked="${on}" aria-label="Toggle ${p.name}" data-toggle-platform="${p.key}"></button>`
            }
          </div>
        `;
      })
      .join('');

    const explorePct = Math.round(exploreRatio * 100);
    const matchPct = 100 - explorePct;

    tabContentHtml = `
      <section class="algo-card" aria-label="Browser platforms">
        <div class="section-head">
          <span class="section-title">Browser platforms</span>
          <span class="section-helper">Desktop &amp; mobile web</span>
        </div>
        ${platformRowsHtml}
      </section>

      <section class="algo-card-white" aria-label="Filtering controls">
        <div class="section-head">
          <span class="section-title">Feed &amp; Detox</span>
          <span class="section-helper">v${activeState?.version ?? 1}</span>
        </div>
        <div class="grid-2" style="margin-bottom:8px;">
          <button id="modeHideBtn" class="algo-btn ${filterMode === 'hide' ? 'algo-btn-primary' : 'algo-btn-secondary'}" style="padding:7px;font-size:12px;">Full Hide</button>
          <button id="modeDimBtn" class="algo-btn ${filterMode === 'dim' ? 'algo-btn-primary' : 'algo-btn-secondary'}" style="padding:7px;font-size:12px;">Dim + Reason</button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-top:1px solid var(--algo-divider);">
          <div>
            <div style="font-size:12px;font-weight:600;">Strict Detox</div>
            <div class="section-helper">Hide Shorts, Reels &amp; suggested clutter</div>
          </div>
          <button id="detoxToggle" type="button" class="algo-toggle" role="switch" aria-checked="${strictDetox}" aria-label="Toggle Strict Detox"></button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-top:1px solid var(--algo-divider);">
          <div>
            <div style="font-size:12px;font-weight:600;">YouTube Home Grid</div>
            <div class="section-helper">Render ranked feed on youtube.com</div>
          </div>
          <button id="autoSteerToggle" type="button" class="algo-toggle" role="switch" aria-checked="${autoSteer}" aria-label="Toggle YouTube Home Grid"></button>
        </div>
        <div style="padding-top:8px;border-top:1px solid var(--algo-divider);">
          <div class="section-head" style="margin-bottom:6px;">
            <span style="font-size:12px;font-weight:600;">Ranking Mode</span>
            <span class="section-helper">${RANKING_MODE_PRESETS[rankingMode].label}${rankingMode === 'balanced' ? ' (Recommended)' : ''}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:6px;" role="group" aria-label="Ranking mode">
            ${(['focused', 'balanced', 'diverse'] as RankingMode[])
              .map(
                (m) => `
              <button type="button" data-ranking-mode="${m}" aria-pressed="${rankingMode === m}" class="algo-btn ${rankingMode === m ? 'algo-btn-primary' : 'algo-btn-secondary'}" style="padding:6px 4px;font-size:11.5px;">${RANKING_MODE_PRESETS[m].label}</button>`,
              )
              .join('')}
          </div>
          <div class="section-helper" style="margin-bottom:8px;">${escapeHtml(RANKING_MODE_PRESETS[rankingMode].shortDescription)}</div>
          <div class="section-head" style="margin-bottom:4px;">
            <span style="font-size:11.5px;font-weight:600;">Fresh picks ratio</span>
            <span id="exploreLabel" class="section-helper">${matchPct}% Core · ${explorePct}% Fresh</span>
          </div>
          <input id="exploreSlider" type="range" min="0" max="50" step="5" value="${explorePct}" aria-label="Fresh picks ratio" style="width:100%;accent-color:var(--algo-orange);" />
        </div>
      </section>

      <section class="algo-card-white" aria-label="Cross-profile sync">
        <div class="section-head">
          <span class="section-title">Sync across Chrome profiles</span>
        </div>
        <div class="grid-2">
          <button id="copyCodeBtn" class="algo-btn algo-btn-secondary" style="padding:7px;font-size:12px;">Copy Sync Code</button>
          <button id="togglePasteBtn" class="algo-btn algo-btn-secondary" style="padding:7px;font-size:12px;">Paste Sync Code</button>
        </div>
        ${
          showPasteSync
            ? `<div style="margin-top:8px;display:flex;gap:6px;">
                <input id="syncCodeInput" class="algo-input" placeholder="Paste ALGO1:... code" />
                <button id="applyCodeBtn" class="algo-btn algo-btn-primary" style="padding:6px 10px;font-size:12px;">Apply</button>
              </div>`
            : ''
        }
      </section>
    `;
  }

  bodyEl.innerHTML = `${toastHtml}${onboardingHtml}${activeCardHtml}${segmentedHtml}${tabContentHtml}`;

  // Footer with optional inline Profile Switcher drawer + full-width orange "Switch Profile" CTA
  const drawerHtml = showProfileDrawer
    ? `
      <div class="drawer" role="region" aria-label="Choose profile">
        ${profiles
          .map(
            (p) => `
          <button type="button" class="profile-option ${p.profile_id === activeProfile.profile_id ? 'active' : ''}" data-pick-profile="${escapeHtml(p.profile_id)}">
            <span>${escapeHtml(p.name)}</span>
            <span style="font-size:11px;font-weight:500;opacity:0.8;">${escapeHtml(p.languages?.[0] || 'Any')} · ${escapeHtml(p.geography?.[0] || 'Global')}</span>
          </button>`,
          )
          .join('')}
        <div style="display:flex;gap:6px;margin-top:4px;">
          <input id="newProfileName" class="algo-input" placeholder="New profile name (e.g. Telugu Rom-Coms)" />
          <button id="createProfileBtn" class="algo-btn algo-btn-primary" style="padding:6px 10px;font-size:12px;">Save</button>
        </div>
      </div>
    `
    : '';

  footerEl.innerHTML = `
    ${drawerHtml}
    <button id="switchProfileBtn" class="algo-btn algo-btn-primary" style="width:100%;padding:11px 14px;font-size:13px;">
      ${showProfileDrawer ? 'Close Profile List' : 'Switch Profile'}
    </button>
  `;

  // Wire listeners
  document.getElementById('tabControl')?.addEventListener('click', () => {
    activeTab = 'control';
    render();
  });
  document.getElementById('tabConnections')?.addEventListener('click', () => {
    activeTab = 'connections';
    render();
  });
  document.getElementById('switchProfileBtn')?.addEventListener('click', () => {
    showProfileDrawer = !showProfileDrawer;
    render();
  });

  // Profile picker & creation
  footerEl.querySelectorAll<HTMLButtonElement>('[data-pick-profile]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.pickProfile;
      if (!pid) return;
      isBusy = true;
      showProfileDrawer = false;
      render();
      chrome.runtime.sendMessage({ type: 'ALGO_ACTIVATE_PROFILE', profileId: pid }, (res) => {
        isBusy = false;
        showToast(res?.ok ? `Switched to ${res.state?.activeProfile?.name}` : 'Could not switch profile');
        render();
      });
    });
  });

  document.getElementById('createProfileBtn')?.addEventListener('click', () => {
    const input = document.getElementById('newProfileName') as HTMLInputElement | null;
    const name = input?.value?.trim() || '';
    if (!name) return;
    isBusy = true;
    showProfileDrawer = false;
    render();
    chrome.runtime.sendMessage(
      { type: 'ALGO_CREATE_PROFILE', name, language: langValue, place: placeValue },
      (res) => {
        isBusy = false;
        showToast(res?.ok ? `Created "${name}"` : 'Could not create profile');
        render();
      },
    );
  });

  // Language & Region live rerank
  const langSelect = document.getElementById('langSelect') as HTMLSelectElement | null;
  const placeSelect = document.getElementById('placeSelect') as HTMLSelectElement | null;
  const handleLangPlace = () => {
    const nextLang = langSelect?.value || 'Any';
    const nextPlace = placeSelect?.value || 'Global';
    isBusy = true;
    render();
    chrome.runtime.sendMessage(
      {
        type: 'ALGO_SET_LANG_PLACE',
        language: nextLang,
        place: nextPlace,
      },
      () => {
        isBusy = false;
        showToast(`Feed updated: ${nextLang} · ${nextPlace}`);
        render();
      },
    );
  };
  langSelect?.addEventListener('change', handleLangPlace);
  placeSelect?.addEventListener('change', handleLangPlace);

  // Quick Pause / Resume button on YouTube status row
  document.getElementById('quickPauseYtBtn')?.addEventListener('click', () => {
    const nextEnabled = !enabledPlatforms.youtube;
    chrome.runtime.sendMessage(
      { type: 'ALGO_SET_PLATFORM_ENABLED', platform: 'youtube', enabled: nextEnabled },
      () => {
        showToast(nextEnabled ? 'ALGO resumed on YouTube' : 'ALGO paused on YouTube');
        void render();
      },
    );
  });

  // First-run Quick Setup (<60s onboarding)
  document.getElementById('skipOnboardingBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_COMPLETE_ONBOARDING' }, () => void render());
  });
  document.getElementById('completeOnboardingBtn')?.addEventListener('click', () => {
    const language = (document.getElementById('onboardLang') as HTMLSelectElement | null)?.value;
    const place = (document.getElementById('onboardPlace') as HTMLSelectElement | null)?.value;
    const profileId = (document.getElementById('onboardIntent') as HTMLSelectElement | null)?.value;
    isBusy = true;
    render();
    chrome.runtime.sendMessage(
      { type: 'ALGO_COMPLETE_ONBOARDING', language, place, profileId },
      () => {
        isBusy = false;
        showToast('Feed activated!');
        void render();
      },
    );
  });

  // Ranking Mode selector (Focused / Balanced / Diverse)
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-ranking-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.rankingMode as RankingMode;
      isBusy = true;
      render();
      chrome.runtime.sendMessage({ type: 'ALGO_SET_RANKING_MODE', rankingMode: mode }, () => {
        isBusy = false;
        showToast(`Ranking mode: ${RANKING_MODE_PRESETS[mode].label}`);
        void render();
      });
    });
  });

  // Reload orphaned tab button (when tab was opened before extension reload)
  document.getElementById('reloadTabBtn')?.addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      if (tabId) {
        chrome.tabs.reload(tabId);
        showToast('Reloading tab to activate filters…');
        let settled = false;
        const pollDelays = [1200, 2600, 4500, 7000];
        for (const delay of pollDelays) {
          setTimeout(async () => {
            if (settled) return;
            const ctx = await detectCurrentTabContext();
            if (ctx.scriptReady || delay === pollDelays[pollDelays.length - 1]) {
              settled = true;
              void render();
            }
          }, delay);
        }
      }
    });
  });

  // Child-Safe Age Filter & No AI Videos shield (located directly in Active Profile card)
  const childSafeSelect = document.getElementById('childSafeSelect') as HTMLSelectElement | null;
  const blockAiBtn = document.getElementById('blockAiBtn') as HTMLButtonElement | null;
  const sendSafetyUpdate = (nextAge: ChildSafeAgeTier, nextBlockAi: boolean) => {
    isBusy = true;
    render();
    chrome.runtime.sendMessage(
      {
        type: 'ALGO_SET_SAFETY_CONTROLS',
        childSafeAge: nextAge,
        blockAiContent: nextBlockAi,
      },
      () => {
        isBusy = false;
        const parts: string[] = [];
        if (nextAge !== 'off') parts.push(`Family Filter: ${CHILD_SAFE_TIER_META[nextAge].shortLabel}`);
        if (nextBlockAi) parts.push('AI-Label Filter ON');
        showToast(parts.length > 0 ? `${parts.join(' · ')} applied` : 'Safety filters updated');
        void render();
      },
    );
  };
  childSafeSelect?.addEventListener('change', () => {
    const nextAge = (childSafeSelect.value || 'off') as ChildSafeAgeTier;
    sendSafetyUpdate(nextAge, Boolean(activeProfile.block_ai_content));
  });
  blockAiBtn?.addEventListener('click', () => {
    const currentAge = (childSafeSelect?.value || activeProfile.child_safe_age || 'off') as ChildSafeAgeTier;
    sendSafetyUpdate(currentAge, !activeProfile.block_ai_content);
  });

  // Include / Avoid chips
  const saveRules = (nextInclude: string[], nextAvoid: string[], msg: string) => {
    isBusy = true;
    render();
    chrome.runtime.sendMessage(
      { type: 'ALGO_UPDATE_RULES', includeTopics: nextInclude, avoidTopics: nextAvoid },
      () => {
        isBusy = false;
        showToast(msg);
        render();
      },
    );
  };

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-remove-include]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.removeInclude;
      saveRules(
        includeTopics.filter((t) => t !== target),
        avoidTopics,
        `Removed ${titleCaseTopic(target || '')}`,
      );
    });
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-remove-avoid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.removeAvoid;
      saveRules(
        includeTopics,
        avoidTopics.filter((t) => t !== target),
        `Removed avoid rule: ${titleCaseTopic(target || '')}`,
      );
    });
  });

  document.getElementById('toggleAddIncludeBtn')?.addEventListener('click', () => {
    showAddInclude = !showAddInclude;
    showAddAvoid = false;
    render();
  });
  document.getElementById('toggleAddAvoidBtn')?.addEventListener('click', () => {
    showAddAvoid = !showAddAvoid;
    showAddInclude = false;
    render();
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-add-include-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.addIncludePreset;
      if (!val) return;
      showAddInclude = false;
      saveRules([...includeTopics, val], avoidTopics, `Added ${val}`);
    });
  });

  document.getElementById('customIncludeBtn')?.addEventListener('click', () => {
    const val = (document.getElementById('customIncludeInput') as HTMLInputElement | null)?.value?.trim();
    if (!val) return;
    showAddInclude = false;
    saveRules([...includeTopics, val], avoidTopics, `Added ${val}`);
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-add-avoid-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.addAvoidPreset;
      if (!val) return;
      showAddAvoid = false;
      saveRules(includeTopics, [...avoidTopics, val], `Avoiding ${val}`);
    });
  });

  document.getElementById('customAvoidBtn')?.addEventListener('click', () => {
    const val = (document.getElementById('customAvoidInput') as HTMLInputElement | null)?.value?.trim();
    if (!val) return;
    showAddAvoid = false;
    saveRules(includeTopics, [...avoidTopics, val], `Avoiding ${val}`);
  });

  // Temporary mode buttons + live countdown tick
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-start-temp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mins = Number(btn.dataset.startTemp) || 30;
      chrome.runtime.sendMessage(
        { type: 'ALGO_START_TEMP_MODE', profileId: activeProfile.profile_id, durationMin: mins },
        () => {
          showToast(`Temporary mode started (${mins} min)`);
          render();
        },
      );
    });
  });

  document.getElementById('tempPauseBtn')?.addEventListener('click', () => {
    const type = tempTimer?.paused ? 'ALGO_RESUME_TEMP_MODE' : 'ALGO_PAUSE_TEMP_MODE';
    chrome.runtime.sendMessage({ type }, () => render());
  });

  document.getElementById('tempEndBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_END_TEMP_MODE' }, () => {
      showToast('Temporary mode ended');
      render();
    });
  });

  if (tempTimer?.active && !tempTimer.paused && tempTimer.endsAt) {
    countdownInterval = window.setInterval(() => {
      const rem = Math.max(0, (tempTimer.endsAt || Date.now()) - Date.now());
      const cdEl = document.getElementById('tempCountdown');
      const barEl = document.getElementById('tempProgress');
      if (cdEl) cdEl.textContent = formatRemaining(rem);
      if (barEl) {
        const p = Math.max(0, Math.min(100, (rem / (tempTimer.durationMin * 60 * 1000)) * 100));
        barEl.style.width = `${p.toFixed(1)}%`;
      }
      if (rem <= 0) {
        chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => render());
      }
    }, 1000);
  }

  // Connections tab listeners
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-toggle-platform]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.togglePlatform as 'youtube' | 'instagram' | 'facebook' | 'tiktok';
      chrome.runtime.sendMessage(
        { type: 'ALGO_SET_PLATFORM_ENABLED', platform: key, enabled: !enabledPlatforms[key] },
        () => render(),
      );
    });
  });

  document.getElementById('modeHideBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_FILTER_MODE', filterMode: 'hide' }, () => render());
  });
  document.getElementById('modeDimBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_FILTER_MODE', filterMode: 'dim' }, () => render());
  });
  document.getElementById('detoxToggle')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_STRICT_DETOX', strictDetox: !strictDetox }, () =>
      render(),
    );
  });
  document.getElementById('autoSteerToggle')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_AUTO_STEER', autoSteer: !autoSteer }, () =>
      render(),
    );
  });

  const exploreSlider = document.getElementById('exploreSlider') as HTMLInputElement | null;
  exploreSlider?.addEventListener('change', () => {
    const pctVal = exploreSlider.value;
    const ratio = Number(pctVal) / 100;
    isBusy = true;
    render();
    chrome.runtime.sendMessage({ type: 'ALGO_SET_EXPLORE_RATIO', exploreRatio: ratio }, () => {
      isBusy = false;
      showToast(`Discovery set to ${pctVal}%`);
      render();
    });
  });

  document.getElementById('copyCodeBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_EXPORT_SYNC_CODE' }, async (res) => {
      if (res?.ok && res.code) {
        try {
          await navigator.clipboard.writeText(res.code);
          showToast('Sync Code copied for other Chrome profiles');
        } catch {
          showToast('Sync Code ready');
        }
        render();
      }
    });
  });

  document.getElementById('togglePasteBtn')?.addEventListener('click', () => {
    showPasteSync = !showPasteSync;
    render();
  });

  document.getElementById('applyCodeBtn')?.addEventListener('click', () => {
    const code = (document.getElementById('syncCodeInput') as HTMLInputElement | null)?.value?.trim();
    if (!code) return;
    isBusy = true;
    render();
    chrome.runtime.sendMessage({ type: 'ALGO_IMPORT_SYNC_CODE', code }, (res) => {
      isBusy = false;
      showPasteSync = false;
      showToast(res?.ok ? 'Profile synced to this Chrome profile' : res?.error || 'Invalid Sync Code');
      render();
    });
  });
}

// Header actions
document.getElementById('settingsBtn')?.addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs.create({ url: chrome.runtime.getURL('manager.html') });
  }
});

document.getElementById('refreshBtn')?.addEventListener('click', () => {
  isBusy = true;
  render();
  chrome.runtime.sendMessage({ type: 'ALGO_REFRESH_FEED' }, () => {
    isBusy = false;
    showToast('Live YouTube feed refreshed');
    render();
  });
});

// Initialize — render immediately from local storage so popup never stalls on Loading
render();
detectCurrentTabContext().then((ctx) => {
  pageCtx = ctx;
  render();
  chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => {
    if (!chrome.runtime.lastError) render();
  });
});
