import type { ActivePreference, PreferenceProfile } from '@algo/shared';
import { LANGUAGE_OPTIONS, PLACE_OPTIONS } from './starter-profiles';

const DEFAULT_API_BASE = 'https://algo--u6uudcs2.preview.devinapps.com';
const contentEl = document.getElementById('content')!;
const badgeEl = document.getElementById('statusBadge')!;

const SYNC_LABELS: Record<string, { text: string; bg: string; fg: string }> = {
  tab: { text: 'Synced & Active', bg: '#dcfce7', fg: '#166534' },
  sync_code: { text: 'Code Synced', bg: '#dbeafe', fg: '#1e40af' },
  chrome_sync: { text: 'Chrome Synced', bg: '#e0e7ff', fg: '#3730a3' },
  standalone: { text: 'Standalone Active', bg: '#fef3c7', fg: '#92400e' },
};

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
    'syncSource',
  ]);

  const apiBase = (data.apiBase as string) || DEFAULT_API_BASE;
  const filterMode = (data.filterMode as 'hide' | 'dim') || 'hide';
  const autoSteer = data.autoSteer === undefined ? true : Boolean(data.autoSteer);
  const strictDetox = Boolean(data.strictDetox);
  const syncSource = (data.syncSource as string) || 'standalone';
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
    chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => render());
    return;
  }

  const pillStyle = SYNC_LABELS[syncSource] || SYNC_LABELS.standalone;
  badgeEl.textContent = pillStyle.text;
  badgeEl.style.background = pillStyle.bg;
  badgeEl.style.color = pillStyle.fg;

  const langValue = activeProfile.languages?.[0] || 'Any';
  const placeValue = activeProfile.geography?.[0] || 'Global';

  const langOptionsHtml = LANGUAGE_OPTIONS.map(
    (l) => `<option value="${l}" ${l === langValue ? 'selected' : ''}>${l}</option>`,
  ).join('');
  const placeOptionsHtml = PLACE_OPTIONS.map(
    (p) => `<option value="${p}" ${p === placeValue ? 'selected' : ''}>${p}</option>`,
  ).join('');

  contentEl.innerHTML = `
    <div style="margin-bottom:8px;">
      <div class="muted">Active Mode (v${activeState?.version ?? 1})</div>
      <div style="font-weight:700;font-size:14px;">${activeProfile.name}</div>
    </div>
    <div class="row" style="margin-bottom:8px;">
      <select id="langSelect" aria-label="Language">${langOptionsHtml}</select>
      <select id="placeSelect" aria-label="Place">${placeOptionsHtml}</select>
    </div>
    <div id="profileList"></div>
    <button id="loadFeedBtn" class="btn-primary" style="margin-top:8px;">Open ${activeProfile.name} on YouTube</button>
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
    <div style="margin-top:10px;padding-top:8px;border-top:1px solid #e2e8f0;">
      <div class="muted" style="margin-bottom:4px;">Sync Across Chrome Profiles</div>
      <div class="row">
        <button id="copyCodeBtn" class="btn-ghost" style="font-size:11px;padding:6px;">Copy Sync Code</button>
        <button id="togglePasteBtn" class="btn-ghost" style="font-size:11px;padding:6px;">Paste Sync Code</button>
      </div>
      <div id="pasteWrap" style="display:none;margin-top:6px;">
        <input id="syncCodeInput" placeholder="Paste ALGO1:... code from your main Chrome profile" />
        <button id="applyCodeBtn" class="btn-primary" style="margin-top:5px;padding:6px;font-size:11px;">Apply Sync Code</button>
      </div>
      <div id="syncMsg" style="font-size:11px;margin-top:4px;color:#0f766e;"></div>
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

  const langSelect = document.getElementById('langSelect') as HTMLSelectElement | null;
  const placeSelect = document.getElementById('placeSelect') as HTMLSelectElement | null;
  const updateLangPlace = () => {
    chrome.runtime.sendMessage(
      {
        type: 'ALGO_SET_LANG_PLACE',
        language: langSelect?.value || 'Any',
        place: placeSelect?.value || 'Global',
      },
      () => render(),
    );
  };
  langSelect?.addEventListener('change', updateLangPlace);
  placeSelect?.addEventListener('change', updateLangPlace);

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

  const syncMsg = document.getElementById('syncMsg')!;
  document.getElementById('copyCodeBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_EXPORT_SYNC_CODE' }, async (res) => {
      if (res?.ok && res.code) {
        try {
          await navigator.clipboard.writeText(res.code);
          syncMsg.style.color = '#0f766e';
          syncMsg.textContent = 'Sync Code copied! Paste it in any other Chrome profile.';
        } catch {
          syncMsg.style.color = '#0f766e';
          syncMsg.textContent = res.code.slice(0, 48) + '...';
        }
      } else {
        syncMsg.style.color = '#be123c';
        syncMsg.textContent = res?.error || 'Could not copy Sync Code.';
      }
    });
  });

  document.getElementById('togglePasteBtn')?.addEventListener('click', () => {
    const wrap = document.getElementById('pasteWrap');
    if (wrap) wrap.style.display = wrap.style.display === 'none' ? 'block' : 'none';
  });

  document.getElementById('applyCodeBtn')?.addEventListener('click', () => {
    const input = document.getElementById('syncCodeInput') as HTMLInputElement | null;
    const code = input?.value?.trim() || '';
    if (!code) {
      syncMsg.style.color = '#be123c';
      syncMsg.textContent = 'Paste a Sync Code first.';
      return;
    }
    chrome.runtime.sendMessage({ type: 'ALGO_IMPORT_SYNC_CODE', code }, (res) => {
      if (res?.ok) {
        syncMsg.style.color = '#0f766e';
        syncMsg.textContent = 'Synced to this Chrome profile ✓';
        render();
      } else {
        syncMsg.style.color = '#be123c';
        syncMsg.textContent = res?.error || 'Invalid Sync Code.';
      }
    });
  });

  document.getElementById('resetYtBtn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://myactivity.google.com/product/youtube' });
  });
  document.getElementById('openDashBtn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: apiBase });
  });
}

// Auto-pull on popup open (and seed standalone starter modes if no ALGO tab is open in this profile)
chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => render());
