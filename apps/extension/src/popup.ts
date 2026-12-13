import type { ActivePreference, PreferenceProfile } from '@algo/shared';

const DEFAULT_API_BASE = 'https://algo--u6uudcs2.preview.devinapps.com';
const contentEl = document.getElementById('content')!;
const badgeEl = document.getElementById('statusBadge')!;

async function render() {
  const data = await chrome.storage.local.get([
    'apiBase',
    'activeProfile',
    'activeState',
    'profiles',
    'filterMode',
    'autoSteer',
    'strictDetox',
    'enabledPlatforms',
  ]);

  const apiBase = (data.apiBase as string) || DEFAULT_API_BASE;
  const filterMode = (data.filterMode as 'hide' | 'dim') || 'hide';
  const autoSteer = data.autoSteer === undefined ? true : Boolean(data.autoSteer);
  const strictDetox = Boolean(data.strictDetox);
  const enabledPlatforms = {
    youtube: true,
    instagram: true,
    facebook: true,
    tiktok: true,
    ...((data.enabledPlatforms as Record<string, boolean>) || {}),
  };
  const activeProfile = data.activeProfile as PreferenceProfile | null;
  const activeState = data.activeState as ActivePreference | null;
  const profiles = (data.profiles as PreferenceProfile[]) || [];

  if (!activeProfile) {
    badgeEl.textContent = 'Ready to sync';
    badgeEl.style.background = '#e0f2fe';
    badgeEl.style.color = '#075985';
    contentEl.innerHTML = `
      <div><strong>Auto-Sync with Unified ALGO URL</strong></div>
      <p class="muted">Open the ALGO Web App tab and pick any mode—your YouTube tabs will sync automatically.</p>
      <button id="syncTabBtn" class="btn-primary">Sync From Open ALGO Tab</button>
      <button id="openBtn" class="btn-ghost">Open ALGO Web App &nearr;</button>
      <div id="errMsg" style="color:#be123c;font-size:11px;margin-top:6px;"></div>
    `;
    document.getElementById('syncTabBtn')?.addEventListener('click', () => {
      const errEl = document.getElementById('errMsg')!;
      errEl.textContent = 'Syncing from ALGO tab...';
      chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, (res) => {
        if (res?.state?.activeProfile) {
          render();
        } else {
          errEl.textContent =
            'Refresh your open ALGO tab once (Ctrl+R) and click Sync again.';
        }
      });
    });
    document.getElementById('openBtn')?.addEventListener('click', () => {
      chrome.tabs.create({ url: apiBase });
    });
    return;
  }

  badgeEl.textContent = 'Synced & Active';
  badgeEl.style.background = '#dcfce7';
  badgeEl.style.color = '#166534';

  const langLabel = activeProfile.languages?.[0] || 'Any Language';
  const placeLabel = activeProfile.geography?.[0] || 'Global';

  contentEl.innerHTML = `
    <div style="margin-bottom:8px;">
      <div class="muted">Active Mode (v${activeState?.version ?? 1})</div>
      <div style="font-weight:700;font-size:14px;">${activeProfile.name}</div>
      <div style="font-size:11px;color:#2563eb;font-weight:600;margin-top:2px;">${langLabel} &bull; ${placeLabel}</div>
    </div>
    <div id="profileList"></div>
    <button id="loadFeedBtn" class="btn-primary" style="margin-top:8px;">Load ${activeProfile.name} on YouTube</button>
    <div class="row" style="margin-top:6px;">
      <button id="modeHideBtn" class="${filterMode === 'hide' ? 'btn-primary' : 'btn-ghost'}">Full Hide</button>
      <button id="modeDimBtn" class="${filterMode === 'dim' ? 'btn-primary' : 'btn-ghost'}">Dim + Reason</button>
    </div>
    <div class="row">
      <button id="autoSteerBtn" class="${autoSteer ? 'btn-primary' : 'btn-ghost'}">Auto-Steer: ${autoSteer ? 'ON' : 'OFF'}</button>
      <button id="detoxBtn" class="${strictDetox ? 'btn-primary' : 'btn-ghost'}">Detox: ${strictDetox ? 'ON' : 'OFF'}</button>
    </div>
    <div style="margin-top:8px;">
      <div class="muted" style="margin-bottom:4px;">Active Platforms (click to toggle)</div>
      <div class="row">
        <button id="platYoutube" class="${enabledPlatforms.youtube ? 'btn-primary' : 'btn-ghost'}" style="padding:5px 4px;font-size:11px;">YT ${enabledPlatforms.youtube ? 'ON' : 'OFF'}</button>
        <button id="platInstagram" class="${enabledPlatforms.instagram ? 'btn-primary' : 'btn-ghost'}" style="padding:5px 4px;font-size:11px;">IG ${enabledPlatforms.instagram ? 'ON' : 'OFF'}</button>
        <button id="platFacebook" class="${enabledPlatforms.facebook ? 'btn-primary' : 'btn-ghost'}" style="padding:5px 4px;font-size:11px;">FB ${enabledPlatforms.facebook ? 'ON' : 'OFF'}</button>
        <button id="platTiktok" class="${enabledPlatforms.tiktok ? 'btn-primary' : 'btn-ghost'}" style="padding:5px 4px;font-size:11px;">TT ${enabledPlatforms.tiktok ? 'ON' : 'OFF'}</button>
      </div>
    </div>
    <div class="row" style="margin-top:8px;">
      <button id="resetYtBtn" class="btn-ghost">Reset YT History &nearr;</button>
      <button id="openDashBtn" class="btn-ghost">Open ALGO &nearr;</button>
    </div>
  `;

  const listEl = document.getElementById('profileList')!;
  for (const p of profiles) {
    const btn = document.createElement('button');
    btn.className = `prof-btn ${p.profile_id === activeProfile.profile_id ? 'active' : ''}`;
    btn.textContent = p.name;
    btn.onclick = () => {
      chrome.runtime.sendMessage({ type: 'ALGO_ACTIVATE_PROFILE', profileId: p.profile_id }, () =>
        render(),
      );
    };
    listEl.appendChild(btn);
  }

  document.getElementById('loadFeedBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_STEER_NOW' });
  });
  document.getElementById('modeHideBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_FILTER_MODE', filterMode: 'hide' }, () => render());
  });
  document.getElementById('modeDimBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_FILTER_MODE', filterMode: 'dim' }, () => render());
  });
  document.getElementById('autoSteerBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_AUTO_STEER', autoSteer: !autoSteer }, () =>
      render(),
    );
  });
  document.getElementById('detoxBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_STRICT_DETOX', strictDetox: !strictDetox }, () =>
      render(),
    );
  });
  const bindPlatform = (id: string, key: 'youtube' | 'instagram' | 'facebook' | 'tiktok') => {
    document.getElementById(id)?.addEventListener('click', () => {
      chrome.runtime.sendMessage(
        { type: 'ALGO_SET_PLATFORM_ENABLED', platform: key, enabled: !enabledPlatforms[key] },
        () => render(),
      );
    });
  };
  bindPlatform('platYoutube', 'youtube');
  bindPlatform('platInstagram', 'instagram');
  bindPlatform('platFacebook', 'facebook');
  bindPlatform('platTiktok', 'tiktok');
  document.getElementById('resetYtBtn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://myactivity.google.com/product/youtube' });
  });
  document.getElementById('openDashBtn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: apiBase });
  });
}

// Auto-pull on popup open so it connects with zero clicks if ALGO tab is open!
chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => render());
