import { DEFAULT_RANKING_MODE, RANKING_MODE_PRESETS, rankDiscoveryFeed } from '@algo/preferences';
import type {
  ActivePreference,
  BanditStat,
  ChildSafeAgeTier,
  DiscoveryItem,
  PreferenceProfile,
  RankingMode,
} from '@algo/shared';
import {
  buildStandaloneActiveState,
  buildStandaloneStarterProfiles,
  type ActivityEntry,
  type TemporaryTimerState,
} from './starter-profiles';
import { fetchAndRankLiveYouTubeFeed } from './youtube-live-fetcher';

const DEFAULT_API_BASE = 'https://algo--u6uudcs2.preview.devinapps.com';
const TEMP_ALARM_NAME = 'algo_temp_mode_end';

export interface PlatformToggleMap {
  youtube: boolean;
  instagram: boolean;
  facebook: boolean;
  tiktok: boolean;
}

const DEFAULT_PLATFORMS: PlatformToggleMap = {
  youtube: true,
  instagram: true,
  facebook: true,
  tiktok: true,
};

const SUPPORTED_PLATFORM_URLS = [
  'https://www.youtube.com/*',
  'https://m.youtube.com/*',
  'https://www.instagram.com/*',
  'https://m.instagram.com/*',
  'https://instagram.com/*',
  'https://www.facebook.com/*',
  'https://m.facebook.com/*',
  'https://touch.facebook.com/*',
  'https://web.facebook.com/*',
  'https://www.tiktok.com/*',
  'https://m.tiktok.com/*',
  'https://tiktok.com/*',
];

export interface StoredExtensionState {
  apiBase: string;
  token: string | null;
  activeProfile: PreferenceProfile | null;
  activeState: ActivePreference | null;
  profiles: PreferenceProfile[];
  discoveryItems: DiscoveryItem[];
  banditStats: Record<string, BanditStat>;
  rankingMode: RankingMode;
  exploreRatio: number;
  onboardingDone: boolean;
  filterMode: 'hide' | 'dim';
  autoSteer: boolean;
  strictDetox: boolean;
  enabledPlatforms: PlatformToggleMap;
  tempTimer: TemporaryTimerState | null;
  activityLog: ActivityEntry[];
  syncSource: 'tab' | 'sync_code' | 'chrome_sync' | 'standalone';
  lastSyncAt: string | null;
  offline: boolean;
}

function appendActivity(
  log: ActivityEntry[],
  type: ActivityEntry['type'],
  summary: string,
): ActivityEntry[] {
  const entry: ActivityEntry = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    type,
    summary,
  };
  return [entry, ...log].slice(0, 40);
}

function mirrorToChromeSync(state: StoredExtensionState): void {
  if (!chrome.storage?.sync) return;
  try {
    chrome.storage.sync
      .set({
        algoSyncActiveProfile: state.activeProfile,
        algoSyncSettings: {
          filterMode: state.filterMode,
          autoSteer: state.autoSteer,
          strictDetox: state.strictDetox,
          rankingMode: state.rankingMode,
          exploreRatio: state.exploreRatio,
          enabledPlatforms: state.enabledPlatforms,
          syncedAt: state.lastSyncAt || new Date().toISOString(),
        },
      })
      .catch(() => {});
  } catch {
    // ignore quota or disabled chrome sync
  }
}

async function getStored(): Promise<StoredExtensionState> {
  const data = await chrome.storage.local.get([
    'apiBase',
    'token',
    'activeProfile',
    'activeState',
    'profiles',
    'discoveryItems',
    'banditStats',
    'rankingMode',
    'exploreRatio',
    'onboardingDone',
    'filterMode',
    'autoSteer',
    'strictDetox',
    'enabledPlatforms',
    'tempTimer',
    'activityLog',
    'syncSource',
    'lastSyncAt',
    'offline',
  ]);

  let activeProfile = (data.activeProfile as PreferenceProfile) || null;
  let activeState = (data.activeState as ActivePreference) || null;
  let profiles = (data.profiles as PreferenceProfile[]) || [];
  let filterMode = (data.filterMode as 'hide' | 'dim') || 'hide';
  let autoSteer = data.autoSteer === undefined ? true : Boolean(data.autoSteer);
  let strictDetox = Boolean(data.strictDetox);
  const isFreshInstall = !activeProfile;
  let rankingMode: RankingMode =
    data.rankingMode === 'focused' ||
    data.rankingMode === 'balanced' ||
    data.rankingMode === 'diverse'
      ? data.rankingMode
      : DEFAULT_RANKING_MODE;
  let exploreRatio =
    typeof data.exploreRatio === 'number'
      ? Math.max(0, Math.min(0.5, data.exploreRatio))
      : RANKING_MODE_PRESETS[rankingMode].exploreRatio;
  let onboardingDone =
    typeof data.onboardingDone === 'boolean' ? data.onboardingDone : !isFreshInstall;
  let enabledPlatforms: PlatformToggleMap = {
    ...DEFAULT_PLATFORMS,
    ...((data.enabledPlatforms as Partial<PlatformToggleMap>) || {}),
  };
  let syncSource =
    (data.syncSource as StoredExtensionState['syncSource']) ||
    (activeProfile ? 'tab' : 'standalone');
  let activityLog = (data.activityLog as ActivityEntry[]) || [];
  const tempTimer = (data.tempTimer as TemporaryTimerState | null) || null;
  const banditStats = (data.banditStats as Record<string, BanditStat>) || {};

  if (!activeProfile) {
    try {
      const synced = await chrome.storage.sync.get(['algoSyncActiveProfile', 'algoSyncSettings']);
      if (synced.algoSyncActiveProfile) {
        activeProfile = synced.algoSyncActiveProfile as PreferenceProfile;
        syncSource = 'chrome_sync';
      }
      if (synced.algoSyncSettings) {
        const s = synced.algoSyncSettings as Partial<StoredExtensionState>;
        if (s.filterMode === 'hide' || s.filterMode === 'dim') filterMode = s.filterMode;
        if (typeof s.autoSteer === 'boolean') autoSteer = s.autoSteer;
        if (typeof s.strictDetox === 'boolean') strictDetox = s.strictDetox;
        if (
          s.rankingMode === 'focused' ||
          s.rankingMode === 'balanced' ||
          s.rankingMode === 'diverse'
        ) {
          rankingMode = s.rankingMode;
        }
        if (typeof s.exploreRatio === 'number') exploreRatio = s.exploreRatio;
        if (s.enabledPlatforms) {
          enabledPlatforms = { ...DEFAULT_PLATFORMS, ...s.enabledPlatforms };
        }
      }
    } catch {
      // ignore if chrome.storage.sync unavailable
    }

    if (profiles.length === 0) {
      profiles = buildStandaloneStarterProfiles();
    }
    if (!activeProfile) {
      activeProfile = profiles[0];
      syncSource = 'standalone';
    } else if (!profiles.some((p) => p.profile_id === activeProfile!.profile_id)) {
      profiles = [activeProfile, ...profiles];
    }
    if (!activeState) {
      activeState = buildStandaloneActiveState(activeProfile.profile_id);
    }

    activityLog = appendActivity(
      activityLog,
      'profile_switch',
      `Initialized profile: ${activeProfile.name}`,
    );

    await chrome.storage.local.set({
      activeProfile,
      activeState,
      profiles,
      filterMode,
      autoSteer,
      strictDetox,
      rankingMode,
      exploreRatio,
      onboardingDone,
      enabledPlatforms,
      activityLog,
      syncSource,
    });
  } else {
    // Ensure upgrading users automatically receive newly added Child-Safe starter profiles
    const starters = buildStandaloneStarterProfiles().filter((p) =>
      p.profile_id.startsWith('standalone_kids_') || p.profile_id.startsWith('standalone_teen_'),
    );
    const missing = starters.filter(
      (sp) => !profiles.some((existing) => existing.profile_id === sp.profile_id),
    );
    if (missing.length > 0) {
      profiles = [...profiles, ...missing];
      await chrome.storage.local.set({ profiles });
    }
  }

  return {
    apiBase: ((data.apiBase as string) || DEFAULT_API_BASE).replace(/\/+$/, ''),
    token: (data.token as string) || null,
    activeProfile,
    activeState,
    profiles,
    discoveryItems: (data.discoveryItems as DiscoveryItem[]) || [],
    banditStats,
    rankingMode,
    exploreRatio,
    onboardingDone,
    filterMode,
    autoSteer,
    strictDetox,
    enabledPlatforms,
    tempTimer,
    activityLog,
    syncSource,
    lastSyncAt: (data.lastSyncAt as string) || null,
    offline: Boolean(data.offline),
  };
}

async function focusOrOpenCleanYouTubeHome(
  opts: { openIfNone?: boolean; forceHome?: boolean } = {},
): Promise<boolean> {
  const ytTabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  if (ytTabs.length === 0) {
    if (opts.openIfNone) {
      await chrome.tabs.create({ url: 'https://www.youtube.com/' });
      return true;
    }
    return false;
  }

  for (const tab of ytTabs) {
    if (!tab.id) continue;
    const url = tab.url || '';
    const isOldAlgoSearch = url.includes('/results') && url.includes('algo_mode=');
    const isWatching = url.includes('/watch') || url.includes('/shorts/');
    if (isOldAlgoSearch || (opts.forceHome && !isWatching && url !== 'https://www.youtube.com/')) {
      await chrome.tabs.update(tab.id, { url: 'https://www.youtube.com/' });
    }
  }
  return true;
}

async function broadcastToPlatforms(state: StoredExtensionState): Promise<void> {
  const tabs = await chrome.tabs.query({ url: SUPPORTED_PLATFORM_URLS });
  for (const tab of tabs) {
    if (tab.id) {
      const tabId = tab.id;
      const tabUrl = tab.url || '';
      chrome.tabs
        .sendMessage(tabId, {
          type: 'ALGO_PROFILE_UPDATED',
          activeProfile: state.activeProfile,
          activeState: state.activeState,
          discoveryItems: state.discoveryItems,
          filterMode: state.filterMode,
          autoSteer: state.autoSteer,
          strictDetox: state.strictDetox,
          enabledPlatforms: state.enabledPlatforms,
          apiBase: state.apiBase,
        })
        .catch(() => {
          // If a Home feed tab was open before an extension reload, its old content script is orphaned.
          // Reload only Home tabs (never interrupt active /watch or /shorts playback).
          const isHomeTab =
            /^https:\/\/(www|m)\.youtube\.com\/(\?.*)?$/.test(tabUrl);
          if (isHomeTab) {
            chrome.tabs.reload(tabId).catch(() => {});
          }
        });
    }
  }
}

/**
 * Silently fetches & ranks a fresh live YouTube Home feed for the active profile's
 * Genre × Language × Region directly inside the extension background worker.
 */
async function refreshLiveYouTubeFeed(
  state: StoredExtensionState,
  forceRefresh = false,
): Promise<StoredExtensionState> {
  if (!state.activeProfile) return state;
  try {
    const items = await fetchAndRankLiveYouTubeFeed(state.activeProfile, {
      rankingMode: state.rankingMode,
      exploreRatio: state.exploreRatio,
      limit: 16,
      banditStats: state.banditStats,
      forceRefresh,
    });
    if (items.length > 0) {
      const updated: StoredExtensionState = {
        ...state,
        discoveryItems: items,
        lastSyncAt: new Date().toISOString(),
        offline: false,
      };
      await chrome.storage.local.set({
        discoveryItems: items,
        lastSyncAt: updated.lastSyncAt,
        offline: false,
      });
      await broadcastToPlatforms(updated);
      return updated;
    }
  } catch {
    // preserve existing cached items if offline
  }
  return state;
}

async function getOpenAlgoTabs() {
  return chrome.tabs.query({
    url: [
      'https://algo--u6uudcs2.preview.devinapps.com/*',
      'http://localhost:5173/*',
      'http://localhost:4100/*',
    ],
  });
}

async function pullFromOpenAlgoTabs(): Promise<boolean> {
  const algoTabs = await getOpenAlgoTabs();
  for (const tab of algoTabs) {
    if (!tab.id) continue;
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'ALGO_BRIDGE_PULL' });
      if (res?.ok) return true;
    } catch {
      // tab might not have content script injected yet
    }
  }
  return false;
}

export function encodeSyncCode(state: StoredExtensionState): string {
  const payload = {
    v: 1,
    activeProfile: state.activeProfile,
    profiles: state.profiles.slice(0, 12),
    discoveryItems: state.discoveryItems.slice(0, 12),
    rankingMode: state.rankingMode,
    exploreRatio: state.exploreRatio,
    filterMode: state.filterMode,
    autoSteer: state.autoSteer,
    strictDetox: state.strictDetox,
    enabledPlatforms: state.enabledPlatforms,
    apiBase: state.apiBase,
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `ALGO1:${btoa(bin)}`;
}

export function decodeSyncCode(raw: string): Partial<StoredExtensionState> | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('ALGO1:')) return null;
  const b64 = trimmed.slice(6).trim();
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json) as Partial<StoredExtensionState> & { v?: number };
  if (!parsed || !parsed.activeProfile) return null;
  return parsed;
}

function applyLocalCreatorFeedback(
  profile: PreferenceProfile,
  action: string,
  creator?: string,
): PreferenceProfile {
  const clean = (creator || '').trim();
  if (!clean) return profile;
  const includeCreators = new Set(profile.include_rules.creators || []);
  const excludeCreators = new Set(profile.exclude_rules.creators || []);
  if (action === 'allow_similar') {
    includeCreators.add(clean);
    excludeCreators.delete(clean);
  } else if (action === 'hide_similar') {
    excludeCreators.add(clean);
    includeCreators.delete(clean);
  }
  return {
    ...profile,
    include_rules: { ...profile.include_rules, creators: Array.from(includeCreators) },
    exclude_rules: { ...profile.exclude_rules, creators: Array.from(excludeCreators) },
    updated_at: new Date().toISOString(),
  };
}

async function restorePreviousProfileFromTemp(): Promise<StoredExtensionState> {
  const state = await getStored();
  if (chrome.alarms) {
    await chrome.alarms.clear(TEMP_ALARM_NAME);
  }
  const prevId = state.tempTimer?.previousProfileId;
  const restored = state.profiles.find((p) => p.profile_id === prevId) || state.profiles[0] || state.activeProfile;
  const nextVersion = (state.activeState?.version ?? 1) + 1;
  const updated: StoredExtensionState = {
    ...state,
    activeProfile: restored,
    activeState: restored
      ? {
          ...(state.activeState || buildStandaloneActiveState(restored.profile_id)),
          profile_id: restored.profile_id,
          version: nextVersion,
          activated_at: new Date().toISOString(),
        }
      : state.activeState,
    tempTimer: null,
    activityLog: appendActivity(
      state.activityLog,
      'temp_mode',
      `Temporary mode ended · restored ${restored?.name || 'previous profile'}`,
    ),
    lastSyncAt: new Date().toISOString(),
  };
  await chrome.storage.local.set(updated);
  mirrorToChromeSync(updated);
  await broadcastToPlatforms(updated);
  return refreshLiveYouTubeFeed(updated, true);
}

if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === TEMP_ALARM_NAME) {
      restorePreviousProfileFromTemp().catch(() => {});
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  getStored().then(async (state) => {
    await broadcastToPlatforms(state);
    if (state.discoveryItems.length === 0) {
      await refreshLiveYouTubeFeed(state, false);
    }
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'ALGO_BRIDGE_PUSH' && msg.payload) {
    getStored().then(async (prev) => {
      const p = msg.payload;
      const nextProfile: PreferenceProfile | null = p.activeProfile || prev.activeProfile;
      const rawItems: DiscoveryItem[] =
        Array.isArray(p.discoveryItems) && p.discoveryItems.length > 0
          ? p.discoveryItems
          : prev.discoveryItems;
      const rankedItems =
        nextProfile && Array.isArray(p.discoveryItems) && p.discoveryItems.length > 0
          ? rankDiscoveryFeed(rawItems, nextProfile, {
              rankingMode: prev.rankingMode,
              exploreRatio: prev.exploreRatio,
              creatorBanditStats: prev.banditStats || {},
            })
          : rawItems;
      const updated: StoredExtensionState = {
        ...prev,
        apiBase: p.apiBase || prev.apiBase,
        token: p.token || prev.token,
        activeProfile: nextProfile,
        activeState: p.activeState || prev.activeState,
        profiles: Array.isArray(p.profiles) && p.profiles.length > 0 ? p.profiles : prev.profiles,
        discoveryItems: rankedItems,
        strictDetox: typeof p.strictDetox === 'boolean' ? p.strictDetox : prev.strictDetox,
        syncSource: 'tab',
        lastSyncAt: p.syncedAt || new Date().toISOString(),
        offline: false,
      };
      await chrome.storage.local.set(updated);
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      if (msg.forceSteer) {
        await focusOrOpenCleanYouTubeHome({ openIfNone: true, forceHome: true });
      }
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SYNC_NOW') {
    pullFromOpenAlgoTabs().then(async (pulled) => {
      let state = await getStored();
      // Check if an active temporary timer already expired while browser slept
      if (state.tempTimer?.active && !state.tempTimer.paused && state.tempTimer.endsAt) {
        if (Date.now() >= state.tempTimer.endsAt) {
          state = await restorePreviousProfileFromTemp();
        }
      }
      if (state.discoveryItems.length === 0) {
        state = await refreshLiveYouTubeFeed(state, false);
      } else {
        await broadcastToPlatforms(state);
      }
      sendResponse({ ok: pulled || Boolean(state.activeProfile), state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_REFRESH_FEED') {
    getStored().then(async (state) => {
      const updated = await refreshLiveYouTubeFeed(state, true);
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_FILTER_MODE') {
    const filterMode: 'hide' | 'dim' = msg.filterMode === 'dim' ? 'dim' : 'hide';
    getStored().then(async (prev) => {
      const updated: StoredExtensionState = { ...prev, filterMode };
      await chrome.storage.local.set({ filterMode });
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_STRICT_DETOX') {
    const strictDetox = Boolean(msg.strictDetox);
    getStored().then(async (prev) => {
      const activityLog = appendActivity(
        prev.activityLog,
        'rule_update',
        `Strict Detox turned ${strictDetox ? 'ON' : 'OFF'}`,
      );
      const updated: StoredExtensionState = { ...prev, strictDetox, activityLog };
      await chrome.storage.local.set({ strictDetox, activityLog });
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_AUTO_STEER') {
    const autoSteer = Boolean(msg.autoSteer);
    getStored().then(async (prev) => {
      const updated: StoredExtensionState = { ...prev, autoSteer };
      await chrome.storage.local.set({ autoSteer });
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_RANKING_MODE') {
    const mode: RankingMode =
      msg.rankingMode === 'focused' ||
      msg.rankingMode === 'balanced' ||
      msg.rankingMode === 'diverse'
        ? msg.rankingMode
        : DEFAULT_RANKING_MODE;
    const presetExplore = RANKING_MODE_PRESETS[mode].exploreRatio;
    getStored().then(async (prev) => {
      const updated: StoredExtensionState = {
        ...prev,
        rankingMode: mode,
        exploreRatio: presetExplore,
      };
      await chrome.storage.local.set({ rankingMode: mode, exploreRatio: presetExplore });
      mirrorToChromeSync(updated);
      const refreshed = await refreshLiveYouTubeFeed(updated, true);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_COMPLETE_ONBOARDING') {
    getStored().then(async (prev) => {
      const chosenProfileId = typeof msg.profileId === 'string' ? msg.profileId : null;
      const chosenLang = typeof msg.language === 'string' ? msg.language : null;
      const chosenPlace = typeof msg.place === 'string' ? msg.place : null;

      let nextProfile =
        (chosenProfileId && prev.profiles.find((p) => p.profile_id === chosenProfileId)) ||
        prev.activeProfile;

      if (nextProfile && (chosenLang || chosenPlace)) {
        nextProfile = {
          ...nextProfile,
          languages: chosenLang ? [chosenLang] : nextProfile.languages,
          geography: chosenPlace ? [chosenPlace] : nextProfile.geography,
          updated_at: new Date().toISOString(),
        };
      }

      const nextProfiles = nextProfile
        ? prev.profiles.map((p) => (p.profile_id === nextProfile!.profile_id ? nextProfile! : p))
        : prev.profiles;
      const nextState: ActivePreference | null = nextProfile
        ? {
            user_id: prev.activeState?.user_id || 'standalone',
            profile_id: nextProfile.profile_id,
            previous_profile_id: prev.activeProfile?.profile_id || null,
            source: 'extension',
            activated_at: new Date().toISOString(),
            expires_at: null,
            version: (prev.activeState?.version ?? 0) + 1,
          }
        : prev.activeState;

      const updated: StoredExtensionState = {
        ...prev,
        activeProfile: nextProfile,
        activeState: nextState,
        profiles: nextProfiles,
        onboardingDone: true,
      };
      await chrome.storage.local.set({
        activeProfile: nextProfile,
        activeState: nextState,
        profiles: nextProfiles,
        onboardingDone: true,
      });
      mirrorToChromeSync(updated);
      const refreshed = await refreshLiveYouTubeFeed(updated, true);
      await broadcastToPlatforms(refreshed);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_EXPLORE_RATIO') {
    const exploreRatio = Math.max(0, Math.min(0.5, Number(msg.exploreRatio) || 0));
    getStored().then(async (prev) => {
      const updated: StoredExtensionState = { ...prev, exploreRatio };
      await chrome.storage.local.set({ exploreRatio });
      mirrorToChromeSync(updated);
      const refreshed = await refreshLiveYouTubeFeed(updated, true);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_PLATFORM_ENABLED' && msg.platform) {
    getStored().then(async (prev) => {
      const platform = msg.platform as keyof PlatformToggleMap;
      const enabledPlatforms: PlatformToggleMap = {
        ...prev.enabledPlatforms,
        [platform]: Boolean(msg.enabled),
      };
      const activityLog = appendActivity(
        prev.activityLog,
        'rule_update',
        `${platform.toUpperCase()} filtering ${msg.enabled ? 'enabled' : 'paused'}`,
      );
      const updated: StoredExtensionState = { ...prev, enabledPlatforms, activityLog };
      await chrome.storage.local.set({ enabledPlatforms, activityLog });
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_LANG_PLACE') {
    getStored().then(async (state) => {
      if (!state.activeProfile) {
        sendResponse({ ok: false });
        return;
      }
      const nextLang =
        typeof msg.language === 'string'
          ? msg.language
          : state.activeProfile.languages?.[0] || 'Any';
      const nextPlace =
        typeof msg.place === 'string'
          ? msg.place
          : state.activeProfile.geography?.[0] || 'Global';
      const updatedProfile: PreferenceProfile = {
        ...state.activeProfile,
        languages: nextLang === 'Any' ? [] : [nextLang],
        geography: nextPlace === 'Global' ? [] : [nextPlace],
        updated_at: new Date().toISOString(),
      };
      const updatedProfiles = state.profiles.map((p) =>
        p.profile_id === updatedProfile.profile_id ? updatedProfile : p,
      );
      const nextVersion = (state.activeState?.version ?? 1) + 1;
      const updatedState: ActivePreference = state.activeState
        ? { ...state.activeState, version: nextVersion, activated_at: new Date().toISOString() }
        : buildStandaloneActiveState(updatedProfile.profile_id);
      const activityLog = appendActivity(
        state.activityLog,
        'rule_update',
        `Updated ${updatedProfile.name}: ${nextLang} · ${nextPlace}`,
      );
      const updated: StoredExtensionState = {
        ...state,
        activeProfile: updatedProfile,
        activeState: updatedState,
        profiles: updatedProfiles,
        activityLog,
        lastSyncAt: new Date().toISOString(),
      };
      await chrome.storage.local.set(updated);
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      const refreshed = await refreshLiveYouTubeFeed(updated, true);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_SAFETY_CONTROLS') {
    getStored().then(async (state) => {
      if (!state.activeProfile) {
        sendResponse({ ok: false });
        return;
      }
      const validTiers: ChildSafeAgeTier[] = ['off', 'kids_4_7', 'kids_8_12', 'teen_13_16'];
      const nextAge: ChildSafeAgeTier = validTiers.includes(msg.childSafeAge)
        ? msg.childSafeAge
        : state.activeProfile.child_safe_age || 'off';
      const nextBlockAi: boolean =
        typeof msg.blockAiContent === 'boolean'
          ? msg.blockAiContent
          : Boolean(state.activeProfile.block_ai_content);

      const updatedProfile: PreferenceProfile = {
        ...state.activeProfile,
        child_safe_age: nextAge,
        block_ai_content: nextBlockAi,
        updated_at: new Date().toISOString(),
      };
      const updatedProfiles = state.profiles.map((p) =>
        p.profile_id === updatedProfile.profile_id ? updatedProfile : p,
      );
      const nextVersion = (state.activeState?.version ?? 1) + 1;
      const updatedState: ActivePreference = state.activeState
        ? { ...state.activeState, version: nextVersion, activated_at: new Date().toISOString() }
        : buildStandaloneActiveState(updatedProfile.profile_id);
      const activityLog = appendActivity(
        state.activityLog,
        'rule_update',
        `Safety updated (${updatedProfile.name}): Child-Safe=${nextAge}, No-AI=${nextBlockAi ? 'ON' : 'OFF'}`,
      );
      const updated: StoredExtensionState = {
        ...state,
        activeProfile: updatedProfile,
        activeState: updatedState,
        profiles: updatedProfiles,
        activityLog,
        lastSyncAt: new Date().toISOString(),
      };
      await chrome.storage.local.set(updated);
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      const refreshed = await refreshLiveYouTubeFeed(updated, true);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_UPDATE_RULES') {
    getStored().then(async (state) => {
      if (!state.activeProfile) {
        sendResponse({ ok: false });
        return;
      }
      const includeTopics: string[] = Array.isArray(msg.includeTopics)
        ? msg.includeTopics.map((s: string) => s.trim()).filter(Boolean)
        : state.activeProfile.include_rules.subcategories;
      const avoidTopics: string[] = Array.isArray(msg.avoidTopics)
        ? msg.avoidTopics.map((s: string) => s.trim()).filter(Boolean)
        : state.activeProfile.exclude_rules.keywords;

      const normInclude = includeTopics.map((t) => t.toLowerCase().replace(/\s+/g, '_'));
      const normAvoid = avoidTopics.map((t) => t.toLowerCase());

      const updatedProfile: PreferenceProfile = {
        ...state.activeProfile,
        include_rules: {
          ...state.activeProfile.include_rules,
          subcategories: normInclude,
          keywords: includeTopics.map((t) => t.toLowerCase()),
        },
        exclude_rules: {
          ...state.activeProfile.exclude_rules,
          categories: normAvoid.filter((t) =>
            ['politics', 'news', 'celebrity', 'violence'].includes(t),
          ),
          keywords: normAvoid,
        },
        updated_at: new Date().toISOString(),
      };
      const updatedProfiles = state.profiles.map((p) =>
        p.profile_id === updatedProfile.profile_id ? updatedProfile : p,
      );
      const nextVersion = (state.activeState?.version ?? 1) + 1;
      const updatedState: ActivePreference = state.activeState
        ? { ...state.activeState, version: nextVersion, activated_at: new Date().toISOString() }
        : buildStandaloneActiveState(updatedProfile.profile_id);
      const activityLog = appendActivity(
        state.activityLog,
        'rule_update',
        `Saved rules on ${updatedProfile.name} (${includeTopics.length} include, ${avoidTopics.length} avoid)`,
      );
      const updated: StoredExtensionState = {
        ...state,
        activeProfile: updatedProfile,
        activeState: updatedState,
        profiles: updatedProfiles,
        activityLog,
        lastSyncAt: new Date().toISOString(),
      };
      await chrome.storage.local.set(updated);
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      const refreshed = await refreshLiveYouTubeFeed(updated, true);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_CREATE_PROFILE' && msg.name) {
    getStored().then(async (state) => {
      const now = new Date().toISOString();
      const name = String(msg.name).trim();
      const base = state.activeProfile || buildStandaloneStarterProfiles()[0];
      const newProfile: PreferenceProfile = {
        ...base,
        profile_id: `custom_${Date.now().toString(36)}`,
        name,
        description: msg.description || `Custom profile: ${name}`,
        is_template: false,
        languages: msg.language && msg.language !== 'Any' ? [msg.language] : base.languages,
        geography: msg.place && msg.place !== 'Global' ? [msg.place] : base.geography,
        created_at: now,
        updated_at: now,
      };
      const profiles = [...state.profiles, newProfile];
      const nextVersion = (state.activeState?.version ?? 1) + 1;
      const updated: StoredExtensionState = {
        ...state,
        activeProfile: newProfile,
        activeState: {
          ...(state.activeState || buildStandaloneActiveState(newProfile.profile_id)),
          profile_id: newProfile.profile_id,
          version: nextVersion,
          activated_at: now,
        },
        profiles,
        activityLog: appendActivity(state.activityLog, 'profile_switch', `Created & activated "${name}"`),
        lastSyncAt: now,
      };
      await chrome.storage.local.set(updated);
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      const refreshed = await refreshLiveYouTubeFeed(updated, true);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_RENAME_PROFILE' && msg.profileId && msg.name) {
    getStored().then(async (state) => {
      const nextName = String(msg.name).trim();
      if (!nextName) {
        sendResponse({ ok: false, error: 'Name required' });
        return;
      }
      const profiles = state.profiles.map((p) =>
        p.profile_id === msg.profileId
          ? { ...p, name: nextName, updated_at: new Date().toISOString() }
          : p,
      );
      const activeProfile: PreferenceProfile | null =
        state.activeProfile && state.activeProfile.profile_id === msg.profileId
          ? { ...state.activeProfile, name: nextName, updated_at: new Date().toISOString() }
          : state.activeProfile;
      const updated: StoredExtensionState = {
        ...state,
        activeProfile,
        profiles,
        activityLog: appendActivity(state.activityLog, 'rule_update', `Renamed profile to "${nextName}"`),
      };
      await chrome.storage.local.set(updated);
      await broadcastToPlatforms(updated);
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_DUPLICATE_PROFILE' && msg.profileId) {
    getStored().then(async (state) => {
      const src = state.profiles.find((p) => p.profile_id === msg.profileId);
      if (!src) {
        sendResponse({ ok: false, error: 'Profile not found' });
        return;
      }
      const now = new Date().toISOString();
      const copy: PreferenceProfile = {
        ...src,
        profile_id: `custom-${Date.now()}`,
        name: `${src.name} (Copy)`,
        created_at: now,
        updated_at: now,
      };
      const updated: StoredExtensionState = {
        ...state,
        profiles: [...state.profiles, copy],
        activityLog: appendActivity(state.activityLog, 'profile_switch', `Duplicated "${src.name}"`),
      };
      await chrome.storage.local.set(updated);
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_DELETE_PROFILE' && msg.profileId) {
    getStored().then(async (state) => {
      if (state.profiles.length <= 1) {
        sendResponse({ ok: false, error: 'Keep at least one profile.' });
        return;
      }
      const target = state.profiles.find((p) => p.profile_id === msg.profileId);
      const remaining = state.profiles.filter((p) => p.profile_id !== msg.profileId);
      const deletedWasActive =
        state.activeProfile?.profile_id === msg.profileId ||
        state.activeState?.profile_id === msg.profileId;
      const nextActive = deletedWasActive ? remaining[0] : state.activeProfile;
      const now = new Date().toISOString();
      const nextActiveState: ActivePreference | null =
        deletedWasActive && nextActive
          ? {
              user_id: state.activeState?.user_id || nextActive.user_id,
              profile_id: nextActive.profile_id,
              previous_profile_id: null,
              expires_at: null,
              version: (state.activeState?.version || 1) + 1,
              source: 'extension',
              activated_at: now,
            }
          : state.activeState;
      const updated: StoredExtensionState = {
        ...state,
        activeProfile: nextActive,
        activeState: nextActiveState,
        profiles: remaining,
        activityLog: appendActivity(
          state.activityLog,
          'profile_switch',
          `Deleted profile "${target?.name || msg.profileId}"`,
        ),
        lastSyncAt: now,
      };
      await chrome.storage.local.set(updated);
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      const finalState = deletedWasActive ? await refreshLiveYouTubeFeed(updated, true) : updated;
      sendResponse({ ok: true, state: finalState });
    });
    return true;
  }

  if (msg?.type === 'ALGO_START_TEMP_MODE') {
    getStored().then(async (state) => {
      const durationMin = Math.max(5, Math.min(180, Number(msg.durationMin) || 30));
      const targetProfile =
        state.profiles.find((p) => p.profile_id === msg.profileId) || state.activeProfile;
      if (!targetProfile || !state.activeProfile) {
        sendResponse({ ok: false });
        return;
      }
      const remainingMs = durationMin * 60 * 1000;
      const endsAt = Date.now() + remainingMs;
      const tempTimer: TemporaryTimerState = {
        active: true,
        paused: false,
        modeName: targetProfile.name,
        profileId: targetProfile.profile_id,
        previousProfileId: state.tempTimer?.previousProfileId || state.activeProfile.profile_id,
        durationMin,
        remainingMs,
        endsAt,
      };
      if (chrome.alarms) {
        await chrome.alarms.create(TEMP_ALARM_NAME, { when: endsAt });
      }
      const nextVersion = (state.activeState?.version ?? 1) + 1;
      const updated: StoredExtensionState = {
        ...state,
        activeProfile: targetProfile,
        activeState: {
          ...(state.activeState || buildStandaloneActiveState(targetProfile.profile_id)),
          profile_id: targetProfile.profile_id,
          version: nextVersion,
          activated_at: new Date().toISOString(),
        },
        tempTimer,
        activityLog: appendActivity(
          state.activityLog,
          'temp_mode',
          `Started temporary mode: ${targetProfile.name} (${durationMin}m)`,
        ),
        lastSyncAt: new Date().toISOString(),
      };
      await chrome.storage.local.set(updated);
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      const refreshed = await refreshLiveYouTubeFeed(updated, true);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_PAUSE_TEMP_MODE') {
    getStored().then(async (state) => {
      if (!state.tempTimer?.active || state.tempTimer.paused) {
        sendResponse({ ok: false });
        return;
      }
      const remainingMs = Math.max(
        1000,
        (state.tempTimer.endsAt || Date.now()) - Date.now(),
      );
      if (chrome.alarms) await chrome.alarms.clear(TEMP_ALARM_NAME);
      const tempTimer: TemporaryTimerState = {
        ...state.tempTimer,
        paused: true,
        remainingMs,
        endsAt: null,
      };
      const updated: StoredExtensionState = { ...state, tempTimer };
      await chrome.storage.local.set({ tempTimer });
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_RESUME_TEMP_MODE') {
    getStored().then(async (state) => {
      if (!state.tempTimer?.active || !state.tempTimer.paused) {
        sendResponse({ ok: false });
        return;
      }
      const endsAt = Date.now() + state.tempTimer.remainingMs;
      if (chrome.alarms) await chrome.alarms.create(TEMP_ALARM_NAME, { when: endsAt });
      const tempTimer: TemporaryTimerState = {
        ...state.tempTimer,
        paused: false,
        endsAt,
      };
      const updated: StoredExtensionState = { ...state, tempTimer };
      await chrome.storage.local.set({ tempTimer });
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_END_TEMP_MODE') {
    restorePreviousProfileFromTemp().then((updated) => {
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_CLEAR_ACTIVITY') {
    chrome.storage.local.set({ activityLog: [] }).then(async () => {
      const state = await getStored();
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_FACTORY_RESET') {
    getStored().then(async () => {
      if (chrome.alarms) await chrome.alarms.clear(TEMP_ALARM_NAME);
      const profiles = buildStandaloneStarterProfiles();
      const activeProfile = profiles[0];
      const fresh: Partial<StoredExtensionState> = {
        activeProfile,
        activeState: buildStandaloneActiveState(activeProfile.profile_id),
        profiles,
        discoveryItems: [],
        banditStats: {},
        exploreRatio: 0.2,
        filterMode: 'hide',
        autoSteer: true,
        strictDetox: false,
        enabledPlatforms: { ...DEFAULT_PLATFORMS },
        tempTimer: null,
        activityLog: appendActivity([], 'rule_update', 'Reset ALGO to clean starter profiles'),
        syncSource: 'standalone',
        lastSyncAt: new Date().toISOString(),
      };
      await chrome.storage.local.set(fresh);
      const state = await getStored();
      mirrorToChromeSync(state);
      const refreshed = await refreshLiveYouTubeFeed(state, true);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_EXPORT_SYNC_CODE') {
    getStored().then((state) => {
      try {
        const code = encodeSyncCode(state);
        sendResponse({ ok: true, code });
      } catch {
        sendResponse({ ok: false, error: 'Failed to generate Sync Code' });
      }
    });
    return true;
  }

  if (msg?.type === 'ALGO_IMPORT_SYNC_CODE' && typeof msg.code === 'string') {
    getStored().then(async (prev) => {
      try {
        const decoded = decodeSyncCode(msg.code);
        if (!decoded || !decoded.activeProfile) {
          sendResponse({ ok: false, error: 'Invalid Sync Code. Copy a fresh code from ALGO.' });
          return;
        }
        const nextProfiles =
          Array.isArray(decoded.profiles) && decoded.profiles.length > 0
            ? decoded.profiles
            : [decoded.activeProfile, ...prev.profiles];
        const updated: StoredExtensionState = {
          ...prev,
          apiBase: decoded.apiBase || prev.apiBase,
          activeProfile: decoded.activeProfile,
          activeState: buildStandaloneActiveState(decoded.activeProfile.profile_id),
          profiles: nextProfiles,
          discoveryItems: Array.isArray(decoded.discoveryItems)
            ? decoded.discoveryItems
            : prev.discoveryItems,
          rankingMode:
            decoded.rankingMode === 'focused' ||
            decoded.rankingMode === 'balanced' ||
            decoded.rankingMode === 'diverse'
              ? decoded.rankingMode
              : prev.rankingMode,
          exploreRatio:
            typeof decoded.exploreRatio === 'number' ? decoded.exploreRatio : prev.exploreRatio,
          filterMode: decoded.filterMode === 'dim' ? 'dim' : 'hide',
          autoSteer: decoded.autoSteer === undefined ? prev.autoSteer : Boolean(decoded.autoSteer),
          strictDetox:
            decoded.strictDetox === undefined ? prev.strictDetox : Boolean(decoded.strictDetox),
          enabledPlatforms: decoded.enabledPlatforms
            ? { ...DEFAULT_PLATFORMS, ...decoded.enabledPlatforms }
            : prev.enabledPlatforms,
          activityLog: appendActivity(
            prev.activityLog,
            'sync',
            `Imported Sync Code (${decoded.activeProfile.name})`,
          ),
          syncSource: 'sync_code',
          lastSyncAt: new Date().toISOString(),
          offline: false,
        };
        await chrome.storage.local.set(updated);
        mirrorToChromeSync(updated);
        await broadcastToPlatforms(updated);
        const refreshed =
          updated.discoveryItems.length === 0
            ? await refreshLiveYouTubeFeed(updated, true)
            : updated;
        sendResponse({ ok: true, state: refreshed });
      } catch {
        sendResponse({ ok: false, error: 'Invalid Sync Code format.' });
      }
    });
    return true;
  }

  if (msg?.type === 'ALGO_STEER_NOW') {
    getStored().then(async (state) => {
      await focusOrOpenCleanYouTubeHome({ openIfNone: true, forceHome: true });
      const refreshed =
        state.discoveryItems.length === 0 ? await refreshLiveYouTubeFeed(state, true) : state;
      await broadcastToPlatforms(refreshed);
      sendResponse({ ok: true, state: refreshed });
    });
    return true;
  }

  if (msg?.type === 'ALGO_ACTIVATE_PROFILE' && msg.profileId) {
    getStored().then(async (state) => {
      // 1. Try open ALGO tab bridge first
      const algoTabs = await getOpenAlgoTabs();
      for (const tab of algoTabs) {
        if (!tab.id) continue;
        try {
          const res = await chrome.tabs.sendMessage(tab.id, {
            type: 'ALGO_BRIDGE_ACTIVATE',
            profileId: msg.profileId,
          });
          if (res?.ok && res.data?.active_profile) {
            const updated: StoredExtensionState = {
              ...state,
              activeProfile: res.data.active_profile,
              activeState: res.data.active_state || state.activeState,
              activityLog: appendActivity(
                state.activityLog,
                'profile_switch',
                `Switched to ${res.data.active_profile.name}`,
              ),
              syncSource: 'tab',
              lastSyncAt: new Date().toISOString(),
              offline: false,
            };
            await chrome.storage.local.set(updated);
            mirrorToChromeSync(updated);
            await broadcastToPlatforms(updated);
            const refreshed = await refreshLiveYouTubeFeed(updated, true);
            sendResponse({ ok: true, state: refreshed });
            return;
          }
        } catch {
          // try next tab
        }
      }

      // 2. Standalone local activation + instant live YouTube reranking
      const localMatch = state.profiles.find((p) => p.profile_id === msg.profileId);
      if (localMatch) {
        const nextVersion = (state.activeState?.version ?? 1) + 1;
        const updated: StoredExtensionState = {
          ...state,
          activeProfile: localMatch,
          activeState: {
            ...(state.activeState || buildStandaloneActiveState(localMatch.profile_id)),
            profile_id: localMatch.profile_id,
            version: nextVersion,
            activated_at: new Date().toISOString(),
          },
          activityLog: appendActivity(
            state.activityLog,
            'profile_switch',
            `Switched to ${localMatch.name}`,
          ),
          lastSyncAt: new Date().toISOString(),
        };
        await chrome.storage.local.set(updated);
        mirrorToChromeSync(updated);
        await broadcastToPlatforms(updated);
        const refreshed = await refreshLiveYouTubeFeed(updated, true);
        sendResponse({ ok: true, state: refreshed });
        return;
      }

      sendResponse({ ok: false, error: 'Profile not found' });
    });
    return true;
  }

  if (
    (msg?.type === 'ALGO_YT_FEEDBACK' || msg?.type === 'ALGO_SOCIAL_FEEDBACK') &&
    msg.feedback
  ) {
    getStored().then(async (state) => {
      if (state.activeProfile && msg.feedback.creator) {
        const creator = String(msg.feedback.creator).trim();
        const creatorKey = creator.toLowerCase();
        const updatedProfile = applyLocalCreatorFeedback(
          state.activeProfile,
          msg.feedback.action,
          creator,
        );
        const updatedProfiles = state.profiles.map((p) =>
          p.profile_id === updatedProfile.profile_id ? updatedProfile : p,
        );
        const prevStat = state.banditStats[creatorKey] || {
          impressions: 1,
          positive: 0,
          negative: 0,
          last_interacted_at: new Date().toISOString(),
        };
        const nextStat: BanditStat = {
          ...prevStat,
          positive:
            prevStat.positive +
            (msg.feedback.action === 'allow_similar'
              ? 3
              : msg.feedback.action === 'watched'
                ? 1
                : 0),
          negative: prevStat.negative + (msg.feedback.action === 'hide_similar' ? 3 : 0),
          last_interacted_at: new Date().toISOString(),
        };
        const banditStats = { ...state.banditStats, [creatorKey]: nextStat };
        const activityLog =
          msg.feedback.action === 'watched'
            ? state.activityLog
            : appendActivity(
                state.activityLog,
                'feedback',
                `${msg.feedback.action === 'allow_similar' ? 'Boosted' : 'Blocked'} creator: ${creator}`,
              );
        const updated: StoredExtensionState = {
          ...state,
          activeProfile: updatedProfile,
          profiles: updatedProfiles,
          banditStats,
          activityLog,
        };
        await chrome.storage.local.set(updated);
        mirrorToChromeSync(updated);
        await broadcastToPlatforms(updated);
      }

      const algoTabs = await getOpenAlgoTabs();
      for (const tab of algoTabs) {
        if (!tab.id) continue;
        try {
          const res = await chrome.tabs.sendMessage(tab.id, {
            type: 'ALGO_BRIDGE_FEEDBACK',
            feedback: msg.feedback,
          });
          if (res?.ok) {
            sendResponse({ ok: true });
            return;
          }
        } catch {
          // try next tab
        }
      }
      sendResponse({ ok: true, localOnly: true });
    });
    return true;
  }

  return false;
});
