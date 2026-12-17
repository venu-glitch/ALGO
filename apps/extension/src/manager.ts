import type { DiscoveryItem, PreferenceProfile } from '@algo/shared';
import {
  AVOID_TOPIC_PRESETS,
  LANGUAGE_OPTIONS,
  NETFLIX_GENRE_PRESETS,
  PLACE_OPTIONS,
  type ActivityEntry,
} from './starter-profiles';

type SectionKey = 'overview' | 'feed' | 'rules' | 'profiles' | 'activity' | 'settings';

const SECTIONS: Array<{ key: SectionKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'feed', label: 'Feed' },
  { key: 'rules', label: 'Rules' },
  { key: 'profiles', label: 'Profiles' },
  { key: 'activity', label: 'Activity' },
  { key: 'settings', label: 'Settings' },
];

let currentSection: SectionKey = 'overview';
let statusBanner = '';

const navEl = document.getElementById('navList')!;
const workEl = document.getElementById('workspace')!;

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function titleCase(raw: string): string {
  return raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function flash(msg: string): void {
  statusBanner = msg;
  window.setTimeout(() => {
    statusBanner = '';
    const el = document.getElementById('mgrBanner');
    if (el) el.remove();
  }, 2600);
}

async function render(): Promise<void> {
  const data = await chrome.storage.local.get([
    'activeProfile',
    'profiles',
    'discoveryItems',
    'rankingMode',
    'exploreRatio',
    'filterMode',
    'autoSteer',
    'strictDetox',
    'enabledPlatforms',
    'activityLog',
  ]);

  const activeProfile = data.activeProfile as PreferenceProfile | null;
  const profiles = (data.profiles as PreferenceProfile[]) || [];
  const discoveryItems = (data.discoveryItems as DiscoveryItem[]) || [];
  const rankingMode =
    data.rankingMode === 'focused' ||
    data.rankingMode === 'balanced' ||
    data.rankingMode === 'diverse'
      ? data.rankingMode
      : 'balanced';
  const exploreRatio = typeof data.exploreRatio === 'number' ? data.exploreRatio : 0.2;
  const filterMode = (data.filterMode as 'hide' | 'dim') || 'hide';
  const autoSteer = data.autoSteer === undefined ? true : Boolean(data.autoSteer);
  const strictDetox = Boolean(data.strictDetox);
  const activityLog = (data.activityLog as ActivityEntry[]) || [];
  const enabledPlatforms = {
    youtube: true,
    instagram: true,
    facebook: true,
    tiktok: true,
    ...((data.enabledPlatforms as Record<string, boolean>) || {}),
  };

  if (!activeProfile) {
    chrome.runtime.sendMessage({ type: 'ALGO_SYNC_NOW' }, () => render());
    return;
  }

  navEl.innerHTML = SECTIONS.map(
    (s) =>
      `<button type="button" class="nav-btn ${currentSection === s.key ? 'active' : ''}" data-nav="${s.key}">${s.label}</button>`,
  ).join('');

  navEl.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentSection = btn.dataset.nav as SectionKey;
      render();
    });
  });

  const langValue = activeProfile.languages?.[0] || 'Any';
  const placeValue = activeProfile.geography?.[0] || 'Global';
  const includeTopics = Array.from(
    new Set(
      (activeProfile.include_rules?.subcategories || []).length > 0
        ? activeProfile.include_rules.subcategories
        : activeProfile.include_rules?.keywords || [],
    ),
  );
  const avoidTopics = Array.from(
    new Set([
      ...(activeProfile.exclude_rules?.categories || []),
      ...(activeProfile.exclude_rules?.keywords || []),
    ]),
  );

  const bannerHtml = statusBanner
    ? `<div id="mgrBanner" class="algo-toast" role="status">${esc(statusBanner)}</div>`
    : '';

  if (currentSection === 'overview') {
    const activePlatCount = Object.values(enabledPlatforms).filter(Boolean).length;
    workEl.innerHTML = `
      ${bannerHtml}
      <div>
        <h1 class="page-title">Overview</h1>
        <p class="algo-muted" style="margin:0;">Your saved rules apply across supported browser tabs in this Chrome profile.</p>
      </div>
      <div class="algo-card">
        <div style="font-size:11px;font-weight:600;color:var(--algo-muted);text-transform:uppercase;">Active profile</div>
        <div style="font-size:20px;font-weight:700;margin-top:4px;">${esc(activeProfile.name)}</div>
        <div class="algo-muted" style="margin-top:4px;">${esc(langValue)} · ${esc(placeValue)} · ${esc(includeTopics.map(titleCase).join(', ') || 'No genres selected')}</div>
      </div>
      <div class="grid-2">
        <div class="algo-card-white">
          <div style="font-size:12px;color:var(--algo-muted);">Include topics</div>
          <div style="font-size:22px;font-weight:700;margin-top:4px;">${includeTopics.length}</div>
        </div>
        <div class="algo-card-white">
          <div style="font-size:12px;color:var(--algo-muted);">Avoid rules</div>
          <div style="font-size:22px;font-weight:700;margin-top:4px;">${avoidTopics.length}</div>
        </div>
        <div class="algo-card-white">
          <div style="font-size:12px;color:var(--algo-muted);">Ranked YouTube items ready</div>
          <div style="font-size:22px;font-weight:700;margin-top:4px;">${discoveryItems.length}</div>
        </div>
        <div class="algo-card-white">
          <div style="font-size:12px;color:var(--algo-muted);">Web platforms enabled</div>
          <div style="font-size:22px;font-weight:700;margin-top:4px;">${activePlatCount} / 4</div>
        </div>
      </div>
      <div class="algo-card-white">
        <div style="font-size:13px;font-weight:700;margin-bottom:4px;">Honest capability boundary</div>
        <div class="algo-muted">ALGO filters visible web cards and renders your ranked YouTube Home grid locally in Chrome. It does not rewrite third-party server algorithms or control native mobile apps.</div>
      </div>
    `;
    return;
  }

  if (currentSection === 'feed') {
    const cardsHtml =
      discoveryItems.length > 0
        ? `<div class="feed-grid">
            ${discoveryItems
              .map(
                (item) => `
              <a class="feed-card" href="${esc(item.watch_url)}" target="_blank" rel="noreferrer" style="text-decoration:none;color:inherit;">
                <img src="${esc(item.thumbnail_url)}" alt="${esc(item.title)}" />
                <div class="feed-card-body">
                  <div style="font-size:13px;font-weight:600;line-height:1.3;">${esc(item.title)}</div>
                  <div class="algo-muted">${esc(item.channel)} · ${esc(item.duration || 'HD')}</div>
                  ${
                    item.ranking
                      ? `<div style="margin-top:auto;font-size:11px;font-weight:600;color:var(--algo-orange);">${item.ranking.bucket === 'explore' ? 'Fresh Discovery' : `${Math.round(item.ranking.final_score)}% Match`}</div>`
                      : ''
                  }
                </div>
              </a>`,
              )
              .join('')}
          </div>`
        : `<div class="algo-card" style="text-align:center;padding:28px;">
            <div style="font-weight:600;margin-bottom:6px;">No live feed items loaded yet</div>
            <div class="algo-muted" style="margin-bottom:12px;">Click Refresh Live Feed to fetch and rank videos for ${esc(activeProfile.name)} (${esc(langValue)} · ${esc(placeValue)}).</div>
          </div>`;

    workEl.innerHTML = `
      ${bannerHtml}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <h1 class="page-title">ALGO Ranked Feed</h1>
          <p class="algo-muted" style="margin:0;">Live YouTube candidates ranked by Hybrid + MMR + UCB1 for ${esc(activeProfile.name)} (${esc(langValue)} · ${esc(placeValue)}).</p>
        </div>
        <button id="mgrRefreshFeed" class="algo-btn algo-btn-primary">Refresh Live Feed</button>
      </div>
      ${cardsHtml}
    `;

    document.getElementById('mgrRefreshFeed')?.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'ALGO_REFRESH_FEED' }, () => {
        flash('Live feed updated');
        render();
      });
    });
    return;
  }

  if (currentSection === 'rules') {
    const langOpts = LANGUAGE_OPTIONS.map(
      (l) => `<option value="${l}" ${l === langValue ? 'selected' : ''}>${l}</option>`,
    ).join('');
    const placeOpts = PLACE_OPTIONS.map(
      (p) => `<option value="${p}" ${p === placeValue ? 'selected' : ''}>${p}</option>`,
    ).join('');

    workEl.innerHTML = `
      ${bannerHtml}
      <div>
        <h1 class="page-title">Netflix-Style Content Rules</h1>
        <p class="algo-muted" style="margin:0;">Select your Language, Region, Include genres, and Avoid topics for <strong>${esc(activeProfile.name)}</strong>.</p>
      </div>
      <div class="algo-card-white">
        <div class="grid-2">
          <div>
            <label for="mgrLang" class="algo-muted" style="display:block;margin-bottom:4px;">Language</label>
            <select id="mgrLang" class="algo-select">${langOpts}</select>
          </div>
          <div>
            <label for="mgrPlace" class="algo-muted" style="display:block;margin-bottom:4px;">Region</label>
            <select id="mgrPlace" class="algo-select">${placeOpts}</select>
          </div>
        </div>
      </div>
      <div class="algo-card-white">
        <div style="font-weight:700;font-size:14px;margin-bottom:8px;">Include genres &amp; topics</div>
        <div class="algo-chips" style="margin-bottom:10px;">
          ${NETFLIX_GENRE_PRESETS.map((g) => {
            const norm = g.toLowerCase().replace(/\s+/g, '_');
            const selected = includeTopics.includes(norm) || includeTopics.includes(g.toLowerCase());
            return `<button type="button" class="algo-chip ${selected ? 'include' : ''}" data-toggle-genre="${esc(norm)}" style="cursor:pointer;">${selected ? '✓ ' : '+ '}${esc(g)}</button>`;
          }).join('')}
        </div>
      </div>
      <div class="algo-card-white">
        <div style="font-weight:700;font-size:14px;margin-bottom:8px;">Avoid topics</div>
        <div class="algo-chips">
          ${AVOID_TOPIC_PRESETS.map((g) => {
            const norm = g.toLowerCase();
            const selected = avoidTopics.includes(norm);
            return `<button type="button" class="algo-chip ${selected ? 'avoid' : ''}" data-toggle-avoid="${esc(norm)}" style="cursor:pointer;${selected ? 'border-color:var(--algo-text);color:var(--algo-text);font-weight:600;' : ''}">${selected ? '✓ ' : '+ '}${esc(g)}</button>`;
          }).join('')}
        </div>
      </div>
    `;

    const updateLP = () => {
      const language = (document.getElementById('mgrLang') as HTMLSelectElement).value;
      const place = (document.getElementById('mgrPlace') as HTMLSelectElement).value;
      chrome.runtime.sendMessage({ type: 'ALGO_SET_LANG_PLACE', language, place }, () => {
        flash(`Updated to ${language} · ${place}`);
        render();
      });
    };
    document.getElementById('mgrLang')?.addEventListener('change', updateLP);
    document.getElementById('mgrPlace')?.addEventListener('change', updateLP);

    workEl.querySelectorAll<HTMLButtonElement>('[data-toggle-genre]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.toggleGenre!;
        const exists = includeTopics.includes(g);
        const next = exists ? includeTopics.filter((t) => t !== g) : [...includeTopics, g];
        chrome.runtime.sendMessage(
          { type: 'ALGO_UPDATE_RULES', includeTopics: next, avoidTopics },
          () => {
            flash('Preferences saved & feed reranked');
            render();
          },
        );
      });
    });

    workEl.querySelectorAll<HTMLButtonElement>('[data-toggle-avoid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.toggleAvoid!;
        const exists = avoidTopics.includes(g);
        const next = exists ? avoidTopics.filter((t) => t !== g) : [...avoidTopics, g];
        chrome.runtime.sendMessage(
          { type: 'ALGO_UPDATE_RULES', includeTopics, avoidTopics: next },
          () => {
            flash('Avoid rules updated');
            render();
          },
        );
      });
    });
    return;
  }

  if (currentSection === 'profiles') {
    workEl.innerHTML = `
      ${bannerHtml}
      <div>
        <h1 class="page-title">Saved Profiles</h1>
        <p class="algo-muted" style="margin:0;">Switch, create, or delete profiles. Switching immediately reranks your YouTube Home grid.</p>
      </div>
      <div class="algo-card-white" style="display:flex;gap:8px;flex-wrap:wrap;">
        <input id="mgrNewProf" class="algo-input" style="flex:1;min-width:200px;" placeholder="New profile name (e.g. Telugu Sitcoms · Weekend)" />
        <button id="mgrCreateProf" class="algo-btn algo-btn-primary">Create Profile</button>
      </div>
      <div class="grid-2">
        ${profiles
          .map((p) => {
            const isAct = p.profile_id === activeProfile.profile_id;
            return `
            <div class="algo-card-white" style="${isAct ? 'border-color:var(--algo-orange);background:var(--algo-orange-soft);' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <strong style="font-size:15px;">${esc(p.name)}</strong>
                ${isAct ? '<span style="font-size:11px;font-weight:700;color:var(--algo-orange);">ACTIVE</span>' : ''}
              </div>
              <div class="algo-muted" style="margin:4px 0 12px 0;">${esc(p.languages?.[0] || 'Any')} · ${esc(p.geography?.[0] || 'Global')}</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${!isAct ? `<button class="algo-btn algo-btn-primary" data-activate="${esc(p.profile_id)}" style="padding:6px 10px;font-size:12px;">Activate</button>` : ''}
                <button class="algo-btn algo-btn-secondary" data-rename="${esc(p.profile_id)}" data-current-name="${esc(p.name)}" style="padding:6px 10px;font-size:12px;">Rename</button>
                <button class="algo-btn algo-btn-secondary" data-duplicate="${esc(p.profile_id)}" style="padding:6px 10px;font-size:12px;">Duplicate</button>
                ${profiles.length > 1 ? `<button class="algo-btn algo-btn-danger" data-delete="${esc(p.profile_id)}" style="padding:6px 10px;font-size:12px;">Delete</button>` : ''}
              </div>
            </div>`;
          })
          .join('')}
      </div>
    `;

    document.getElementById('mgrCreateProf')?.addEventListener('click', () => {
      const name = (document.getElementById('mgrNewProf') as HTMLInputElement).value.trim();
      if (!name) return;
      chrome.runtime.sendMessage({ type: 'ALGO_CREATE_PROFILE', name }, () => {
        flash(`Created "${name}"`);
        render();
      });
    });

    workEl.querySelectorAll<HTMLButtonElement>('[data-activate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        chrome.runtime.sendMessage(
          { type: 'ALGO_ACTIVATE_PROFILE', profileId: btn.dataset.activate },
          () => {
            flash('Profile activated');
            render();
          },
        );
      });
    });

    workEl.querySelectorAll<HTMLButtonElement>('[data-rename]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextName = window.prompt('Rename profile:', btn.dataset.currentName || '');
        if (!nextName || !nextName.trim()) return;
        chrome.runtime.sendMessage(
          { type: 'ALGO_RENAME_PROFILE', profileId: btn.dataset.rename, name: nextName.trim() },
          () => {
            flash(`Renamed to "${nextName.trim()}"`);
            render();
          },
        );
      });
    });

    workEl.querySelectorAll<HTMLButtonElement>('[data-duplicate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        chrome.runtime.sendMessage(
          { type: 'ALGO_DUPLICATE_PROFILE', profileId: btn.dataset.duplicate },
          () => {
            flash('Profile duplicated');
            render();
          },
        );
      });
    });

    workEl.querySelectorAll<HTMLButtonElement>('[data-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!window.confirm('Delete this profile?')) return;
        chrome.runtime.sendMessage(
          { type: 'ALGO_DELETE_PROFILE', profileId: btn.dataset.delete },
          () => {
            flash('Profile deleted');
            render();
          },
        );
      });
    });
    return;
  }

  if (currentSection === 'activity') {
    workEl.innerHTML = `
      ${bannerHtml}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <h1 class="page-title">Activity</h1>
          <p class="algo-muted" style="margin:0;">Stored locally in this Chrome profile only. No browsing history is collected.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="mgrExportStudy" class="algo-btn algo-btn-secondary" title="Downloads anonymized JSONL with zero video titles, creator names, or URLs for HCI/RecSys user studies">Export Study JSONL</button>
          ${activityLog.length > 0 ? '<button id="mgrClearAct" class="algo-btn algo-btn-secondary">Clear Activity</button>' : ''}
        </div>
      </div>
      <div class="algo-card-white" style="padding:16px;margin-bottom:14px;">
        <h2 style="font-size:15px;margin:0 0 4px 0;">Beta Feedback Export (User-Reviewed)</h2>
        <p class="algo-muted" style="margin:0 0 12px 0;font-size:12px;">
          Nothing is uploaded automatically. Review the exact JSON below before copying or downloading. Video titles, channel names, URLs, and browsing history are never included automatically.
        </p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:8px;">
          <select id="fbType" class="algo-select" aria-label="Feedback type">
            <option value="false_positive">False positive (hid something wanted)</option>
            <option value="false_negative">False negative (missed unwanted item)</option>
            <option value="beta_checkin">Beta check-in snapshot</option>
          </select>
          <select id="fbSurface" class="algo-select" aria-label="YouTube surface">
            <option value="youtube_home">YouTube Home</option>
            <option value="youtube_shorts">YouTube Shorts</option>
            <option value="popup_or_manager">Popup / Manager</option>
          </select>
          <input id="fbSignal" class="algo-input" placeholder="Matched rule / signal (optional)" aria-label="Matched rule or signal" />
        </div>
        <textarea id="fbComment" class="algo-input" rows="2" placeholder="Optional comment (do not include personal info)" aria-label="Optional feedback comment" style="width:100%;box-sizing:border-box;margin-bottom:8px;resize:vertical;"></textarea>
        <div style="font-size:11px;font-weight:700;margin-bottom:4px;">Exact JSON preview to be shared:</div>
        <pre id="mgrFeedbackPreview" style="margin:0 0 10px 0;padding:10px;border-radius:8px;background:var(--algo-bg-soft,#f6f4f0);font-size:11px;overflow:auto;max-height:170px;"></pre>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="mgrCopyFeedback" class="algo-btn algo-btn-primary" style="font-size:12px;">Copy Reviewed JSON</button>
          <button type="button" id="mgrDownloadFeedback" class="algo-btn algo-btn-secondary" style="font-size:12px;">Download JSON</button>
        </div>
      </div>
      <div class="algo-card-white" style="padding:0;overflow:hidden;">
        ${
          activityLog.length > 0
            ? activityLog
                .map(
                  (a) => `
              <div class="activity-row">
                <span>${esc(a.summary)}</span>
                <span class="algo-muted">${new Date(a.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>`,
                )
                .join('')
            : '<div style="padding:28px;text-align:center;" class="algo-muted">No activity recorded yet.</div>'
        }
      </div>
    `;
    const buildReviewedFeedback = () => {
      const fbType = (document.getElementById('fbType') as HTMLSelectElement | null)?.value || 'false_positive';
      const fbSurface = (document.getElementById('fbSurface') as HTMLSelectElement | null)?.value || 'youtube_home';
      const fbSignal = ((document.getElementById('fbSignal') as HTMLInputElement | null)?.value || '').trim();
      const fbComment = ((document.getElementById('fbComment') as HTMLTextAreaElement | null)?.value || '').trim();
      const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const isRecent = (e: ActivityEntry) => {
        const ts = Date.parse(e.timestamp);
        return Number.isFinite(ts) && ts >= sevenDaysAgoMs;
      };
      const isUserProfileSwitch = (e: ActivityEntry) =>
        e.type === 'profile_switch' && !e.summary.startsWith('Initialized');
      const isTempModeStart = (e: ActivityEntry) =>
        e.type === 'temp_mode' && !e.summary.startsWith('Temporary mode ended');
      return {
        schema_version: '1.0',
        record_type: 'beta_feedback_report',
        exported_hour_utc: `${new Date().toISOString().slice(0, 13)}:00:00Z`,
        extension_version: chrome.runtime.getManifest?.().version || '8.2.2',
        report_type: fbType,
        surface: fbSurface,
        active_profile_preset: activeProfile.name,
        ranking_mode: rankingMode,
        explore_ratio: exploreRatio,
        filter_mode: filterMode,
        strict_detox: strictDetox,
        family_filter_tier: activeProfile.child_safe_age || 'off',
        ai_label_filter_enabled: Boolean(activeProfile.block_ai_content),
        matched_rule_or_signal: fbSignal || null,
        optional_comment: fbComment || null,
        local_activity_counts: {
          last_7_days: {
            profile_switches: activityLog.filter((e) => isRecent(e) && isUserProfileSwitch(e)).length,
            temporary_mode_starts: activityLog.filter((e) => isRecent(e) && isTempModeStart(e)).length,
            rule_updates: activityLog.filter((e) => isRecent(e) && e.type === 'rule_update').length,
          },
          total_logged_events: activityLog.length,
        },
      };
    };

    const refreshFeedbackPreview = () => {
      const pre = document.getElementById('mgrFeedbackPreview');
      if (pre) pre.textContent = JSON.stringify(buildReviewedFeedback(), null, 2);
    };
    refreshFeedbackPreview();
    ['fbType', 'fbSurface', 'fbSignal', 'fbComment'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', refreshFeedbackPreview);
      document.getElementById(id)?.addEventListener('change', refreshFeedbackPreview);
    });
    document.getElementById('mgrCopyFeedback')?.addEventListener('click', () => {
      const text = JSON.stringify(buildReviewedFeedback(), null, 2);
      navigator.clipboard?.writeText(text).then(
        () => flash('Copied reviewed feedback JSON to clipboard'),
        () => flash('Clipboard unavailable — use Download JSON instead'),
      );
    });
    document.getElementById('mgrDownloadFeedback')?.addEventListener('click', () => {
      const text = `${JSON.stringify(buildReviewedFeedback(), null, 2)}\n`;
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `algo-beta-feedback-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flash('Downloaded reviewed Beta Feedback JSON');
    });

    document.getElementById('mgrExportStudy')?.addEventListener('click', () => {
      const header = {
        record_type: 'session_snapshot',
        schema_version: '1.0',
        exported_hour_utc: `${new Date().toISOString().slice(0, 13)}:00:00Z`,
        explore_ratio: exploreRatio,
        filter_mode: filterMode,
        strict_detox: strictDetox,
        enabled_platforms: enabledPlatforms,
        profile_count: profiles.length,
        active_language_count: activeProfile.languages.length,
        active_region_count: activeProfile.geography.length,
        active_include_rules:
          activeProfile.include_rules.subcategories.length +
          activeProfile.include_rules.creators.length +
          activeProfile.include_rules.keywords.length,
        active_exclude_rules:
          activeProfile.exclude_rules.categories.length +
          activeProfile.exclude_rules.creators.length +
          activeProfile.exclude_rules.keywords.length,
      };
      const rows = [
        JSON.stringify(header),
        ...activityLog.map((entry) =>
          JSON.stringify({
            record_type: 'activity_event',
            event_type: entry.type,
            timestamp_hour_utc: `${new Date(entry.timestamp).toISOString().slice(0, 13)}:00:00Z`,
          }),
        ),
      ];
      const blob = new Blob([`${rows.join('\n')}\n`], { type: 'application/x-ndjson' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `algo-study-export-${new Date().toISOString().slice(0, 10)}.jsonl`;
      a.click();
      URL.revokeObjectURL(url);
      flash('Exported anonymized Research Study JSONL (no titles, creators, or URLs)');
    });
    document.getElementById('mgrClearAct')?.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'ALGO_CLEAR_ACTIVITY' }, () => {
        flash('Activity cleared');
        render();
      });
    });
    return;
  }

  // Settings
  const explorePct = Math.round(exploreRatio * 100);
  workEl.innerHTML = `
    ${bannerHtml}
    <div>
      <h1 class="page-title">Settings</h1>
      <p class="algo-muted" style="margin:0;">Detox controls, Match vs. Discovery balance, Cross-Profile Sync, and Factory Reset.</p>
    </div>
    <div class="algo-card-white" style="display:flex;flex-direction:column;gap:12px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div><strong>Strict Detox</strong><div class="algo-muted">Hide Shorts, Reels &amp; suggested shelves</div></div>
        <button id="mgrDetox" type="button" class="algo-toggle" role="switch" aria-checked="${strictDetox}"></button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--algo-divider);padding-top:10px;">
        <div><strong>YouTube Home Grid</strong><div class="algo-muted">Render ranked feed on youtube.com</div></div>
        <button id="mgrSteer" type="button" class="algo-toggle" role="switch" aria-checked="${autoSteer}"></button>
      </div>
      <div style="border-top:1px solid var(--algo-divider);padding-top:10px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <strong>Filter Display</strong>
          <span class="algo-muted">${filterMode === 'hide' ? 'Full Hide' : 'Dim + Reason'}</span>
        </div>
        <div class="grid-2">
          <button id="mgrHide" class="algo-btn ${filterMode === 'hide' ? 'algo-btn-primary' : 'algo-btn-secondary'}">Full Hide</button>
          <button id="mgrDim" class="algo-btn ${filterMode === 'dim' ? 'algo-btn-primary' : 'algo-btn-secondary'}">Dim + Reason</button>
        </div>
      </div>
      <div style="border-top:1px solid var(--algo-divider);padding-top:10px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <strong>Core Match vs. Fresh Discovery</strong>
          <span class="algo-muted">${100 - explorePct}% Core · ${explorePct}% Fresh</span>
        </div>
        <input id="mgrExplore" type="range" min="0" max="50" step="5" value="${explorePct}" style="width:100%;accent-color:var(--algo-orange);" />
      </div>
    </div>
    <div class="algo-card-white">
      <strong style="display:block;margin-bottom:6px;">Sync across Chrome profiles</strong>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <button id="mgrCopyCode" class="algo-btn algo-btn-secondary">Copy Sync Code</button>
      </div>
      <div style="display:flex;gap:8px;">
        <input id="mgrPasteInput" class="algo-input" placeholder="Paste ALGO1:... Sync Code here" />
        <button id="mgrPasteBtn" class="algo-btn algo-btn-primary">Import</button>
      </div>
    </div>
    <div class="algo-card-white" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
      <div>
        <strong>Factory Reset ALGO</strong>
        <div class="algo-muted">Restore starter profiles and clear learned creator signals in this Chrome profile.</div>
      </div>
      <button id="mgrReset" class="algo-btn algo-btn-danger">Reset ALGO</button>
    </div>
  `;

  document.getElementById('mgrDetox')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_STRICT_DETOX', strictDetox: !strictDetox }, () =>
      render(),
    );
  });
  document.getElementById('mgrSteer')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_AUTO_STEER', autoSteer: !autoSteer }, () =>
      render(),
    );
  });
  document.getElementById('mgrHide')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_FILTER_MODE', filterMode: 'hide' }, () =>
      render(),
    );
  });
  document.getElementById('mgrDim')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_SET_FILTER_MODE', filterMode: 'dim' }, () => render());
  });
  document.getElementById('mgrExplore')?.addEventListener('change', (e) => {
    const val = Number((e.target as HTMLInputElement).value) / 100;
    chrome.runtime.sendMessage({ type: 'ALGO_SET_EXPLORE_RATIO', exploreRatio: val }, () => {
      flash('Ranking balance updated');
      render();
    });
  });
  document.getElementById('mgrCopyCode')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'ALGO_EXPORT_SYNC_CODE' }, async (res) => {
      if (res?.ok && res.code) {
        await navigator.clipboard.writeText(res.code).catch(() => {});
        flash('Sync Code copied to clipboard');
        render();
      }
    });
  });
  document.getElementById('mgrPasteBtn')?.addEventListener('click', () => {
    const code = (document.getElementById('mgrPasteInput') as HTMLInputElement).value.trim();
    if (!code) return;
    chrome.runtime.sendMessage({ type: 'ALGO_IMPORT_SYNC_CODE', code }, (res) => {
      flash(res?.ok ? 'Sync Code imported' : res?.error || 'Invalid Sync Code');
      render();
    });
  });
  document.getElementById('mgrReset')?.addEventListener('click', () => {
    if (!window.confirm('Reset ALGO to clean starter profiles?')) return;
    chrome.runtime.sendMessage({ type: 'ALGO_FACTORY_RESET' }, () => {
      flash('ALGO reset to clean starter profiles');
      render();
    });
  });
}

render();
