import type { ActivePreference, PreferenceProfile } from '@algo/shared';

const DEFAULT_API_BASE = 'https://algo--u6uudcs2.preview.devinapps.com';
const contentEl = document.getElementById('content')!;
const badgeEl = document.getElementById('statusBadge')!;

async function render() {
  const data = await chrome.storage.local.get([
    'apiBase',
    'token',
    'activeProfile',
    'activeState',
    'profiles',
    'filterMode',
    'offline',
  ]);

  const apiBase = (data.apiBase as string) || DEFAULT_API_BASE;
  const filterMode = (data.filterMode as 'hide' | 'dim') || 'hide';

  if (!data.token) {
    badgeEl.textContent = 'Not connected';
    badgeEl.style.background = '#e2e8f0';
    badgeEl.style.color = '#475569';
    contentEl.innerHTML = `
      <div><strong>Connect to Unified ALGO URL</strong></div>
      <p class="muted">When you switch modes in ALGO, youtube.com updates automatically.</p>
      <label class="muted">ALGO URL</label>
      <input id="apiUrlInput" type="text" value="${apiBase}" />
      <button id="demoBtn" class="btn-primary">Connect Demo Account</button>
      <button id="openBtn" class="btn-ghost">Open ALGO Web App &nearr;</button>
      <div id="errMsg" style="color:#be123c;font-size:11px;margin-top:6px;"></div>
    `;
    document.getElementById('demoBtn')?.addEventListener('click', () => {
      const urlVal = (document.getElementById('apiUrlInput') as HTMLInputElement).value;
      const errEl = document.getElementById('errMsg')!;
      errEl.textContent = 'Connecting...';
      chrome.runtime.sendMessage({ type: 'ALGO_DEMO_CONNECT', apiBase: urlVal }, (res) => {
        if (res?.ok) {
          render();
        } else {
          errEl.textContent =
            'Could not connect. Make sure you opened the ALGO URL in Chrome first (signed in).';
        }
      });
    });
    document.getElementById('openBtn')?.addEventListener('click', () => {
      const urlVal = (document.getElementById('apiUrlInput') as HTMLInputElement).value;
      chrome.tabs.create({ url: urlVal });
    });
    return;
  }

  const activeProfile = data.activeProfile as PreferenceProfile | null;
  const activeState = data.activeState as ActivePreference | null;
  const profiles = (data.profiles as PreferenceProfile[]) || [];
  const offline = Boolean(data.offline);

  badgeEl.textContent = offline ? 'Offline Cache' : 'Synced & Active';
  badgeEl.style.background = offline ? '#fef3c7' : '#dcfce7';
  badgeEl.style.color = offline ? '#92400e' : '#166534';

  contentEl.innerHTML = `
    <div style="margin-bottom:8px;">
      <div class="muted">Active Mode (v${activeState?.version ?? 1})</div>
      <div style="font-weight:700;font-size:14px;">${activeProfile?.name ?? 'None'}</div>
    </div>
    <div id="profileList"></div>
    <div class="row" style="margin-top:10px;">
      <button id="modeHideBtn" class="${filterMode === 'hide' ? 'btn-primary' : 'btn-ghost'}">Full Hide</button>
      <button id="modeDimBtn" class="${filterMode === 'dim' ? 'btn-primary' : 'btn-ghost'}">Dim + Reason</button>
    </div>
    <div class="row">
      <button id="syncBtn" class="btn-ghost">Sync Now</button>
      <button id="openDashBtn" class="btn-ghost">Open ALGO &nearr;</button>
    </div>
  `;

  const listEl = document.getElementById('profileList')!;
  for (const p of profiles) {
    const btn = document.createElement('button');
    btn.className = `prof-btn ${p.profile_id === activeProfile?.profile_id ? 'active' : ''}`;
    btn.textContent = p.name;
    btn.onclick = () => {
      chrome.runtime.sendMessage({ type: 'ALGO_ACTIVATE_PROFILE', profileId: p.profile_id }, () =>
        render(),
      );
    };
    listEl.appendChild(btn);
  }

  document.getElementById('modeHideBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_FILTER_MODE', filterMode: 'hide' }, () => render());
  });
  document.getElementById('modeDimBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_FILTER_MODE', filterMode: 'dim' }, () => render());
  });
  document.getElementById('syncBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => render());
  });
  document.getElementById('openDashBtn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: apiBase });
  });
}

render();
