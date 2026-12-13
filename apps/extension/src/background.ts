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

async function syncFromApi(): Promise<StoredExtensionState> {
  const state = await getStored();
  if (!state.token) return state;

  try {
    const init: RequestInit = {
      credentials: 'include',
      headers: { Authorization: `Bearer ${state.token}` },
    };
    const [activeRes, profRes] = await Promise.all([
      fetch(`${state.apiBase}/v1/preferences/active`, init),
      fetch(`${state.apiBase}/v1/profiles`, init),
    ]);

    if (!activeRes.ok || !profRes.ok) {
      throw new Error(`HTTP ${activeRes.status}/${profRes.status}`);
    }

    const activeData = await activeRes.json();
    const profiles = (await profRes.json()) as PreferenceProfile[];

    // Record heartbeat so unified ALGO dashboard shows YouTube Desktop as filtering_active
    fetch(`${state.apiBase}/v1/platforms/extension/heartbeat`, {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${state.token}` },
    }).catch(() => {});

    const updated: StoredExtensionState = {
      ...state,
      activeProfile: activeData.active_profile,
      activeState: activeData.active_state,
      profiles,
      lastSyncAt: new Date().toISOString(),
      offline: false,
    };

    await chrome.storage.local.set(updated);
    await broadcastToYouTube(updated);
    return updated;
  } catch {
    await chrome.storage.local.set({ offline: true });
    return { ...state, offline: true };
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('algo-sync', { periodInMinutes: 0.5 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'algo-sync') {
    syncFromApi();
  }
});

// Automatically sync whenever user switches to or loads a YouTube tab
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.url?.startsWith('https://www.youtube.com')) {
      syncFromApi();
    }
  } catch {
    // ignore closed tabs
  }
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url?.startsWith('https://www.youtube.com')) {
    syncFromApi();
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'ALGO_SYNC_NOW') {
    syncFromApi().then(sendResponse);
    return true;
  }
  if (msg?.type === 'ALGO_SET_API_BASE') {
    const clean = String(msg.apiBase || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
    chrome.storage.local.set({ apiBase: clean }).then(() => sendResponse({ ok: true, apiBase: clean }));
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
  if (msg?.type === 'ALGO_DEMO_CONNECT') {
    getStored().then(async (state) => {
      const targetBase = msg.apiBase
        ? String(msg.apiBase).trim().replace(/\/+$/, '')
        : state.apiBase;
      try {
        const res = await fetch(`${targetBase}/v1/auth/demo`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        await chrome.storage.local.set({ apiBase: targetBase, token: data.access_token });
        const synced = await syncFromApi();
        sendResponse({ ok: true, state: synced });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    });
    return true;
  }
  if (msg?.type === 'ALGO_ACTIVATE_PROFILE') {
    getStored().then(async (state) => {
      if (!state.token) return sendResponse({ ok: false });
      try {
        await fetch(`${state.apiBase}/v1/preferences/activate`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${state.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            profile_id: msg.profileId,
            source: 'extension',
            idempotency_key: `ext_${msg.profileId}_${Date.now()}`,
          }),
        });
        const synced = await syncFromApi();
        sendResponse({ ok: true, state: synced });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    });
    return true;
  }
  return false;
});
