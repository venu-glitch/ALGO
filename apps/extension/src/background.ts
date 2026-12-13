import type { ActivePreference, PreferenceProfile } from '@algo/shared';

const DEFAULT_API_BASE = 'http://localhost:4000';

interface StoredExtensionState {
  apiBase: string;
  token: string | null;
  activeProfile: PreferenceProfile | null;
  activeState: ActivePreference | null;
  profiles: PreferenceProfile[];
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
    'lastSyncAt',
    'offline',
  ]);
  return {
    apiBase: (data.apiBase as string) || DEFAULT_API_BASE,
    token: (data.token as string) || null,
    activeProfile: (data.activeProfile as PreferenceProfile) || null,
    activeState: (data.activeState as ActivePreference) || null,
    profiles: (data.profiles as PreferenceProfile[]) || [],
    lastSyncAt: (data.lastSyncAt as string) || null,
    offline: Boolean(data.offline),
  };
}

async function syncFromApi(): Promise<StoredExtensionState> {
  const state = await getStored();
  if (!state.token) return state;

  try {
    const headers = { Authorization: `Bearer ${state.token}` };
    const [activeRes, profRes] = await Promise.all([
      fetch(`${state.apiBase}/v1/preferences/active`, { headers }),
      fetch(`${state.apiBase}/v1/profiles`, { headers }),
    ]);

    if (!activeRes.ok || !profRes.ok) {
      throw new Error('Sync failed');
    }

    const activeData = await activeRes.json();
    const profiles = (await profRes.json()) as PreferenceProfile[];

    // Record heartbeat so ALGO dashboard shows youtube_browser as filtering_active
    fetch(`${state.apiBase}/v1/platforms/extension/heartbeat`, {
      method: 'POST',
      headers,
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

    // Push updated rules to all open YouTube tabs
    const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs
          .sendMessage(tab.id, {
            type: 'ALGO_PROFILE_UPDATED',
            activeProfile: updated.activeProfile,
            activeState: updated.activeState,
          })
          .catch(() => {});
      }
    }
    return updated;
  } catch {
    await chrome.storage.local.set({ offline: true });
    return { ...state, offline: true };
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('algo-sync', { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'algo-sync') {
    syncFromApi();
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'ALGO_SYNC_NOW') {
    syncFromApi().then(sendResponse);
    return true;
  }
  if (msg?.type === 'ALGO_DEMO_CONNECT') {
    getStored().then(async (state) => {
      try {
        const res = await fetch(`${state.apiBase}/v1/auth/demo`, { method: 'POST' });
        const data = await res.json();
        await chrome.storage.local.set({ token: data.access_token });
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
