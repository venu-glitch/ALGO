import type { ActivePreference, PreferenceProfile } from '@algo/shared';

export const DEFAULT_API_BASE = 'https://algo--u6uudcs2.preview.devinapps.com';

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

function buildYouTubeUrlForProfile(profile: PreferenceProfile): string {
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

  const fullQuery = [lang, place, genreQuery].filter(Boolean).join(' ').trim();

  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    fullQuery,
  )}&algo_mode=${encodeURIComponent(profile.profile_id)}`;
}

async function steerYouTubeTabs(
  profile: PreferenceProfile | null,
  opts: { force?: boolean; openIfNone?: boolean } = {},
): Promise<void> {
  if (!profile) return;
  const targetUrl = buildYouTubeUrlForProfile(profile);
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  if (tabs.length === 0) {
    if (opts.openIfNone) {
      await chrome.tabs.create({ url: targetUrl });
    }
    return;
  }
  for (const tab of tabs) {
    if (!tab.id) continue;
    const url = tab.url || '';
    const isWatching = url.includes('/watch') || url.includes('/shorts/');
    if (!opts.force && isWatching) continue;
    if (!opts.force && url === targetUrl) continue;
    await chrome.tabs.update(tab.id, { url: targetUrl }).catch(() => {});
  }
}

export interface StoredExtensionState {
  apiBase: string;
  token: string | null;
  activeProfile: PreferenceProfile | null;
  activeState: ActivePreference | null;
  profiles: PreferenceProfile[];
  filterMode: 'hide' | 'dim';
  autoSteer: boolean;
  strictDetox: boolean;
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
    'autoSteer',
    'strictDetox',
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
    autoSteer: data.autoSteer === undefined ? true : Boolean(data.autoSteer),
    strictDetox: Boolean(data.strictDetox),
    lastSyncAt: (data.lastSyncAt as string) || null,
    offline: Boolean(data.offline),
  };
}

async function broadcastToYouTube(
  state: StoredExtensionState,
  opts: { steerNow?: boolean } = {},
): Promise<void> {
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  for (const tab of tabs) {
    if (tab.id) {
      chrome.tabs
        .sendMessage(tab.id, {
          type: 'ALGO_PROFILE_UPDATED',
          activeProfile: state.activeProfile,
          activeState: state.activeState,
          filterMode: state.filterMode,
          autoSteer: state.autoSteer,
          strictDetox: state.strictDetox,
          apiBase: state.apiBase,
          steerNow: Boolean(opts.steerNow),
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
      const prevUrl = prev.activeProfile ? buildYouTubeUrlForProfile(prev.activeProfile) : null;
      const nextProfile: PreferenceProfile | null = p.activeProfile || prev.activeProfile;
      const nextUrl = nextProfile ? buildYouTubeUrlForProfile(nextProfile) : null;
      const prefChanged = Boolean(nextUrl && nextUrl !== prevUrl);
      const updated: StoredExtensionState = {
        ...prev,
        apiBase: p.apiBase || prev.apiBase,
        token: p.token || prev.token,
        activeProfile: nextProfile,
        activeState: p.activeState || prev.activeState,
        profiles: Array.isArray(p.profiles) ? p.profiles : prev.profiles,
        strictDetox: typeof p.strictDetox === 'boolean' ? p.strictDetox : prev.strictDetox,
        lastSyncAt: p.syncedAt || new Date().toISOString(),
        offline: false,
      };
      await chrome.storage.local.set(updated);
      await broadcastToYouTube(updated, { steerNow: false });
      const forceSteer = Boolean(msg.forceSteer);
      if ((prefChanged && updated.autoSteer) || forceSteer) {
        await steerYouTubeTabs(updated.activeProfile, {
          force: forceSteer,
          openIfNone: forceSteer,
        });
      }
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

  if (msg?.type === 'ALGO_SET_STRICT_DETOX') {
    const strictDetox = Boolean(msg.strictDetox);
    chrome.storage.local.set({ strictDetox }).then(async () => {
      const state = await getStored();
      await broadcastToYouTube(state);
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_SET_AUTO_STEER') {
    const autoSteer = Boolean(msg.autoSteer);
    chrome.storage.local.set({ autoSteer }).then(async () => {
      const state = await getStored();
      await broadcastToYouTube(state);
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (msg?.type === 'ALGO_STEER_NOW') {
    getStored().then(async (state) => {
      await steerYouTubeTabs(state.activeProfile, { force: true, openIfNone: true });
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
        await broadcastToYouTube(nextState, { steerNow: false });
        if (nextState.autoSteer) {
          await steerYouTubeTabs(picked, { force: false, openIfNone: true });
        }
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
