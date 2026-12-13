import type { ActivePreference, PreferenceProfile } from '@algo/shared';

const contentEl = document.getElementById('content')!;
const badgeEl = document.getElementById('statusBadge')!;

async function render() {
  const data = await chrome.storage.local.get([
    'token',
    'activeProfile',
    'activeState',
    'profiles',
    'offline',
  ]);

  if (!data.token) {
    badgeEl.textContent = 'Not connected';
    badgeEl.style.background = '#e2e8f0';
    badgeEl.style.color = '#475569';
    contentEl.innerHTML = `
      <div><strong>Connect to ALGO</strong></div>
      <p class="muted">Sync your active preference profile to filter YouTube cards locally in under 50 ms.</p>
      <button id="demoBtn" class="btn-primary">Connect Demo Account (localhost:4000)</button>
    `;
    document.getElementById('demoBtn')?.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'ALGO_DEMO_CONNECT' }, () => render());
    });
    return;
  }

  const activeProfile = data.activeProfile as PreferenceProfile | null;
  const activeState = data.activeState as ActivePreference | null;
  const profiles = (data.profiles as PreferenceProfile[]) || [];
  const offline = Boolean(data.offline);

  badgeEl.textContent = offline ? 'Offline Cache' : 'Filtering Active';
  badgeEl.style.background = offline ? '#fef3c7' : '#dcfce7';
  badgeEl.style.color = offline ? '#92400e' : '#166534';

  contentEl.innerHTML = `
    <div style="margin-bottom:8px;">
      <div class="muted">Active Mode (v${activeState?.version ?? 1})</div>
      <div style="font-weight:700;font-size:14px;">${activeProfile?.name ?? 'None'}</div>
    </div>
    <div id="profileList"></div>
    <button id="syncBtn" class="btn-ghost">Sync Now</button>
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

  document.getElementById('syncBtn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => render());
  });
}

render();
