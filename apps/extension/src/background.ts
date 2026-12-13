import type { ActivePreference, DiscoveryItem, PreferenceProfile } from '@algo/shared';
import {
  buildStandaloneActiveState,
  buildStandaloneStarterProfiles,
} from './starter-profiles';

const DEFAULT_API_BASE = 'https://algo--u6uudcs2.preview.devinapps.com';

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
  'https://www.instagram.com/*',
  'https://instagram.com/*',
  'https://www.facebook.com/*',
  'https://web.facebook.com/*',
  'https://www.tiktok.com/*',
];

export interface StoredExtensionState {
  apiBase: string;
  token: string | null;
  activeProfile: PreferenceProfile | null;
  activeState: ActivePreference | null;
  profiles: PreferenceProfile[];
  discoveryItems: DiscoveryItem[];
  filterMode: 'hide' | 'dim';
  autoSteer: boolean;
  strictDetox: boolean;
  enabledPlatforms: PlatformToggleMap;
  syncSource: 'tab' | 'sync_code' | 'chrome_sync' | 'standalone';
  lastSyncAt: string | null;
  offline: boolean;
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
          enabledPlatforms: state.enabledPlatforms,
          syncedAt: state.lastSyncAt || new Date().toISOString(),
        },
      })
      .catch(() => {});
  } catch {
    // ignore chrome.storage.sync quota or disabled sync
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
    'filterMode',
    'autoSteer',
    'strictDetox',
    'enabledPlatforms',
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
  let enabledPlatforms: PlatformToggleMap = {
    ...DEFAULT_PLATFORMS,
    ...((data.enabledPlatforms as Partial<PlatformToggleMap>) || {}),
  };
  let syncSource =
    (data.syncSource as StoredExtensionState['syncSource']) ||
    (activeProfile ? 'tab' : 'standalone');

  // If this Chrome profile has no local ALGO state yet, try chrome.storage.sync first, then seed standalone starter modes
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

    await chrome.storage.local.set({
      activeProfile,
      activeState,
      profiles,
      filterMode,
      autoSteer,
      strictDetox,
      enabledPlatforms,
      syncSource,
    });
  }

  return {
    apiBase: ((data.apiBase as string) || DEFAULT_API_BASE).replace(/\/+$/, ''),
    token: (data.token as string) || null,
    activeProfile,
    activeState,
    profiles,
    discoveryItems: (data.discoveryItems as DiscoveryItem[]) || [],
    filterMode,
    autoSteer,
    strictDetox,
    enabledPlatforms,
    syncSource,
    lastSyncAt: (data.lastSyncAt as string) || null,
    offline: Boolean(data.offline),
  };
}

/**
 * Ensures YouTube tabs stay on clean https://www.youtube.com/ Home (never exposing search queries in the URL bar).
 */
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
      chrome.tabs
        .sendMessage(tab.id, {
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
        .catch(() => {});
    }
  }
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

function encodeSyncCode(state: StoredExtensionState): string {
  const payload = {
    v: 1,
    activeProfile: state.activeProfile,
    profiles: state.profiles.slice(0, 12),
    discoveryItems: state.discoveryItems.slice(0, 12),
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

function decodeSyncCode(raw: string): Partial<StoredExtensionState> | null {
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

chrome.runtime.onInstalled.addListener(() => {
  getStored().then((state) => broadcastToPlatforms(state));
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'ALGO_BRIDGE_PUSH' && msg.payload) {
    getStored().then(async (prev) => {
      const p = msg.payload;
      const updated: StoredExtensionState = {
        ...prev,
        apiBase: p.apiBase || prev.apiBase,
        token: p.token || prev.token,
        activeProfile: p.activeProfile || prev.activeProfile,
        activeState: p.activeState || prev.activeState,
        profiles: Array.isArray(p.profiles) && p.profiles.length > 0 ? p.profiles : prev.profiles,
        discoveryItems: Array.isArray(p.discoveryItems) ? p.discoveryItems : prev.discoveryItems,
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
      const state = await getStored();
      await broadcastToPlatforms(state);
      sendResponse({ ok: pulled || Boolean(state.activeProfile), state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_FILTER_MODE') {
    const filterMode: 'hide' | 'dim' = msg.filterMode === 'dim' ? 'dim' : 'hide';
    chrome.storage.local.set({ filterMode }).then(async () => {
      const state = await getStored();
      mirrorToChromeSync(state);
      await broadcastToPlatforms(state);
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_STRICT_DETOX') {
    const strictDetox = Boolean(msg.strictDetox);
    chrome.storage.local.set({ strictDetox }).then(async () => {
      const state = await getStored();
      mirrorToChromeSync(state);
      await broadcastToPlatforms(state);
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_AUTO_STEER') {
    const autoSteer = Boolean(msg.autoSteer);
    chrome.storage.local.set({ autoSteer }).then(async () => {
      const state = await getStored();
      mirrorToChromeSync(state);
      await broadcastToPlatforms(state);
      sendResponse({ ok: true, state });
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
      await chrome.storage.local.set({ enabledPlatforms });
      const state = await getStored();
      mirrorToChromeSync(state);
      await broadcastToPlatforms(state);
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_LANG_PLACE') {
    getStored().then(async (state) => {
      if (!state.activeProfile) {
        sendResponse({ ok: false });
        return;
      }
      const nextLang = typeof msg.language === 'string' ? msg.language : state.activeProfile.languages?.[0] || 'Any';
      const nextPlace = typeof msg.place === 'string' ? msg.place : state.activeProfile.geography?.[0] || 'Global';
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
      const updated: StoredExtensionState = {
        ...state,
        activeProfile: updatedProfile,
        activeState: updatedState,
        profiles: updatedProfiles,
        lastSyncAt: new Date().toISOString(),
      };
      await chrome.storage.local.set(updated);
      mirrorToChromeSync(updated);
      await broadcastToPlatforms(updated);
      sendResponse({ ok: true, state: updated });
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
          filterMode: decoded.filterMode === 'dim' ? 'dim' : 'hide',
          autoSteer: decoded.autoSteer === undefined ? prev.autoSteer : Boolean(decoded.autoSteer),
          strictDetox:
            decoded.strictDetox === undefined ? prev.strictDetox : Boolean(decoded.strictDetox),
          enabledPlatforms: decoded.enabledPlatforms
            ? { ...DEFAULT_PLATFORMS, ...decoded.enabledPlatforms }
            : prev.enabledPlatforms,
          syncSource: 'sync_code',
          lastSyncAt: new Date().toISOString(),
          offline: false,
        };
        await chrome.storage.local.set(updated);
        mirrorToChromeSync(updated);
        await broadcastToPlatforms(updated);
        sendResponse({ ok: true, state: updated });
      } catch {
        sendResponse({ ok: false, error: 'Invalid Sync Code format.' });
      }
    });
    return true;
  }

  if (msg?.type === 'ALGO_STEER_NOW') {
    getStored().then(async (state) => {
      await focusOrOpenCleanYouTubeHome({ openIfNone: true, forceHome: true });
      await broadcastToPlatforms(state);
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg?.type === 'ALGO_ACTIVATE_PROFILE' && msg.profileId) {
    getStored().then(async (state) => {
      // 1. Try syncing via open ALGO tab if available in this Chrome profile
      const algoTabs = await getOpenAlgoTabs();
      for (const tab of algoTabs) {
        if (!tab.id) continue;
        try {
          const res = await chrome.tabs.sendMessage(tab.id, {
            type: 'ALGO_BRIDGE_ACTIVATE',
            profileId: msg.profileId,
          });
          if (res?.ok && res.data) {
            const updated: StoredExtensionState = {
              ...state,
              activeProfile: res.data.active_profile || state.activeProfile,
              activeState: res.data.active_state || state.activeState,
              syncSource: 'tab',
              lastSyncAt: new Date().toISOString(),
              offline: false,
            };
            await chrome.storage.local.set(updated);
            mirrorToChromeSync(updated);
            await broadcastToPlatforms(updated);
            sendResponse({ ok: true, state: updated });
            return;
          }
        } catch {
          // try next tab
        }
      }

      // 2. Fallback: activate locally so any Chrome profile works without needing an ALGO tab open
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
          lastSyncAt: new Date().toISOString(),
        };
        await chrome.storage.local.set(updated);
        mirrorToChromeSync(updated);
        await broadcastToPlatforms(updated);
        sendResponse({ ok: true, state: updated });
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
      // Always update local active profile immediately so standalone Chrome profiles learn too
      if (state.activeProfile && msg.feedback.creator) {
        const updatedProfile = applyLocalCreatorFeedback(
          state.activeProfile,
          msg.feedback.action,
          msg.feedback.creator,
        );
        const updatedProfiles = state.profiles.map((p) =>
          p.profile_id === updatedProfile.profile_id ? updatedProfile : p,
        );
        const updated: StoredExtensionState = {
          ...state,
          activeProfile: updatedProfile,
          profiles: updatedProfiles,
        };
        await chrome.storage.local.set(updated);
        mirrorToChromeSync(updated);
        await broadcastToPlatforms(updated);
      }

      // Also forward to ALGO tab if one is open in this Chrome profile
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
