import type { ActivePreference, DiscoveryItem, PreferenceProfile } from '@algo/shared';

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
  lastSyncAt: string | null;
  offline: boolean;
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
    'lastSyncAt',
    'offline',
  ]);
  return {
    apiBase: ((data.apiBase as string) || DEFAULT_API_BASE).replace(/\/+$/, ''),
    token: (data.token as string) || null,
    activeProfile: (data.activeProfile as PreferenceProfile) || null,
    activeState: (data.activeState as ActivePreference) || null,
    profiles: (data.profiles as PreferenceProfile[]) || [],
    discoveryItems: (data.discoveryItems as DiscoveryItem[]) || [],
    filterMode: (data.filterMode as 'hide' | 'dim') || 'hide',
    autoSteer: data.autoSteer === undefined ? true : Boolean(data.autoSteer),
    strictDetox: Boolean(data.strictDetox),
    enabledPlatforms: {
      ...DEFAULT_PLATFORMS,
      ...((data.enabledPlatforms as Partial<PlatformToggleMap>) || {}),
    },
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
        profiles: Array.isArray(p.profiles) ? p.profiles : prev.profiles,
        discoveryItems: Array.isArray(p.discoveryItems) ? p.discoveryItems : prev.discoveryItems,
        strictDetox: typeof p.strictDetox === 'boolean' ? p.strictDetox : prev.strictDetox,
        lastSyncAt: p.syncedAt || new Date().toISOString(),
        offline: false,
      };
      await chrome.storage.local.set(updated);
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
      await broadcastToPlatforms(state);
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_STRICT_DETOX') {
    const strictDetox = Boolean(msg.strictDetox);
    chrome.storage.local.set({ strictDetox }).then(async () => {
      const state = await getStored();
      await broadcastToPlatforms(state);
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_AUTO_STEER') {
    const autoSteer = Boolean(msg.autoSteer);
    chrome.storage.local.set({ autoSteer }).then(async () => {
      const state = await getStored();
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
      await broadcastToPlatforms(state);
      sendResponse({ ok: true, state });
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
              lastSyncAt: new Date().toISOString(),
              offline: false,
            };
            await chrome.storage.local.set(updated);
            await broadcastToPlatforms(updated);
            sendResponse({ ok: true, state: updated });
            return;
          }
        } catch {
          // try next tab
        }
      }
      sendResponse({ ok: false, error: 'Keep the ALGO tab open to switch profiles' });
    });
    return true;
  }

  if (
    (msg?.type === 'ALGO_YT_FEEDBACK' || msg?.type === 'ALGO_SOCIAL_FEEDBACK') &&
    msg.feedback
  ) {
    getOpenAlgoTabs().then(async (algoTabs) => {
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
      sendResponse({ ok: false });
    });
    return true;
  }

  return false;
});
