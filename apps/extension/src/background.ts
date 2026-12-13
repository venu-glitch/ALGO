import type { ActivePreference, PreferenceProfile } from '@algo/shared';

export const DEFAULT_API_BASE = 'https://algo--u6uudcs2.preview.devinapps.com';

export interface StoredExtensionState {
  apiBase: string;
  token: string | null;
  activeProfile: PreferenceProfile | null;
  activeState: ActivePreference | null;
  profiles: PreferenceProfile[];
  filterMode: 'hide' | 'dim';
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
    'filterMode',
    'lastSyncAt',
    'offline',
  ]);
  return {
    apiBase: ((data.apiBase as string) || DEFAULT_API_BASE).replace(/\/+$/, ''),
    token: (data.token as string) || null,
    activeProfile: (data.activeProfile as PreferenceProfile) || null,
    activeState: (data.activeState as ActivePreference) || null,
    profiles: (data.profiles as PreferenceProfile[]) || [],
    filterMode: (data.filterMode as 'hide' | 'dim') || 'hide',
    lastSyncAt: (data.lastSyncAt as string) || null,
    offline: Boolean(data.offline),
  };
}

async function broadcastToYouTube(state: StoredExtensionState): Promise<void> {
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  for (const tab of tabs) {
    if (tab.id) {
      chrome.tabs
        .sendMessage(tab.id, {
          type: 'ALGO_PROFILE_UPDATED',
          activeProfile: state.activeProfile,
          activeState: state.activeState,
          filterMode: state.filterMode,
          apiBase: state.apiBase,
        })
        .catch(() => {});
    }
  }
}

async function pullFromOpenAlgoTabs(): Promise<boolean> {
  const algoTabs = await chrome.tabs.query({
    url: [
      'https://algo--u6uudcs2.preview.devinapps.com/*',
      'http://localhost:5173/*',
      'http://localhost:4100/*',
    ],
  });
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
        lastSyncAt: p.syncedAt || new Date().toISOString(),
        offline: false,
      };
      await chrome.storage.local.set(updated);
      await broadcastToYouTube(updated);
      sendResponse({ ok: true, state: updated });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SYNC_NOW') {
    pullFromOpenAlgoTabs().then(async (pulled) => {
      const state = await getStored();
      await broadcastToYouTube(state);
      sendResponse({ ok: pulled || Boolean(state.activeProfile), state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_FILTER_MODE') {
    const filterMode: 'hide' | 'dim' = msg.filterMode === 'dim' ? 'dim' : 'hide';
    chrome.storage.local.set({ filterMode }).then(async () => {
      const state = await getStored();
      await broadcastToYouTube(state);
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_ACTIVATE_PROFILE' && msg.profileId) {
    getStored().then(async (state) => {
      const picked = state.profiles.find((p) => p.profile_id === msg.profileId);
      if (picked) {
        const nextState: StoredExtensionState = {
          ...state,
          activeProfile: picked,
          activeState: state.activeState
            ? { ...state.activeState, profile_id: picked.profile_id, version: state.activeState.version + 1 }
            : null,
          lastSyncAt: new Date().toISOString(),
        };
        await chrome.storage.local.set(nextState);
        await broadcastToYouTube(nextState);
      }

      // Also notify any open ALGO tab to persist the switch server-side (same-origin)
      const algoTabs = await chrome.tabs.query({
        url: [
          'https://algo--u6uudcs2.preview.devinapps.com/*',
          'http://localhost:5173/*',
          'http://localhost:4100/*',
        ],
      });
      for (const tab of algoTabs) {
        if (tab.id) {
          chrome.tabs
            .sendMessage(tab.id, { type: 'ALGO_BRIDGE_ACTIVATE', profileId: msg.profileId })
            .catch(() => {});
        }
      }
      sendResponse({ ok: true });
    });
    return true;
  }
  return false;
});
