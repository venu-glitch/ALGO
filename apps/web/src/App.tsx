import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Filter,
  Mic,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { AlgoApiClient } from '@algo/api-client';
import { PRIMARY_CATEGORIES, SUBCATEGORIES } from '@algo/taxonomy';
import { normalizeWeights } from '@algo/preferences';
import type {
  ActivePreference,
  ContentClassification,
  DiscoveryItem,
  EvaluationResult,
  PlatformAdapterInfo,
  PreferenceProfile,
  User,
} from '@algo/shared';

const API_BASE = import.meta.env.VITE_API_URL || '';

const LANGUAGE_OPTIONS = [
  'Any',
  'English',
  'Telugu',
  'Hindi',
  'Tamil',
  'Malayalam',
  'Kannada',
  'Korean',
  'Spanish',
  'Japanese',
];

const PLACE_OPTIONS = [
  'Global',
  'India',
  'Hyderabad',
  'Mumbai',
  'Chennai',
  'Bengaluru',
  'USA',
  'UK',
  'Canada',
  'South Korea',
  'Japan',
];

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    filtering_active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    filtering_supported: 'bg-blue-100 text-blue-800 border-blue-200',
    preference_synced: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    partially_supported: 'bg-amber-100 text-amber-800 border-amber-200',
    unsupported: 'bg-slate-100 text-slate-600 border-slate-200',
    error: 'bg-rose-100 text-rose-800 border-rose-200',
  };
  const label = status.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${styles[status] || styles.unsupported}`}
    >
      {label}
    </span>
  );
}

function formatRemaining(expiresAt: string | null, nowMs: number): string | null {
  if (!expiresAt) return null;
  const diff = Date.parse(expiresAt) - nowMs;
  if (diff <= 0) return 'Restoring...';
  const mins = Math.floor(diff / 60_000);
  const secs = Math.floor((diff % 60_000) / 1000);
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('algo_token'));
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('algo_user');
    return saved ? (JSON.parse(saved) as User) : null;
  });

  const api = useMemo(() => new AlgoApiClient(API_BASE, () => token), [token]);

  const [tab, setTab] = useState<'discovery' | 'profiles' | 'simulator' | 'reset' | 'platforms'>(
    'discovery',
  );
  const [strictDetox, setStrictDetox] = useState<boolean>(
    () => localStorage.getItem('algo_strict_detox') === '1',
  );
  const [exploreRatio, setExploreRatio] = useState<number>(() => {
    const saved = Number(localStorage.getItem('algo_explore_ratio'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 0.5 ? saved : 0.2;
  });
  const [confirmFactoryReset, setConfirmFactoryReset] = useState(false);
  const [profiles, setProfiles] = useState<PreferenceProfile[]>([]);
  const [activeState, setActiveState] = useState<ActivePreference | null>(null);
  const [activeProfile, setActiveProfile] = useState<PreferenceProfile | null>(null);
  const [adapters, setAdapters] = useState<PlatformAdapterInfo[]>([]);
  const [discovery, setDiscovery] = useState<{
    profile_name: string;
    query_used?: string;
    ranking_engine?: string;
    explore_ratio?: number;
    source?: string;
    weights_used: Record<string, number>;
    slot_allocation: Record<string, number>;
    filtered_out_count?: number;
    items: DiscoveryItem[];
  } | null>(null);

  const [playingVideo, setPlayingVideo] = useState<DiscoveryItem | null>(null);
  const [editingProfile, setEditingProfile] = useState<PreferenceProfile | null>(null);
  const [quickSaveOpen, setQuickSaveOpen] = useState(false);
  const [quickSaveName, setQuickSaveName] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [commandText, setCommandText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  // Auth form
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Simulator form
  const [simTitle, setSimTitle] = useState('Late Night Monologue: Political Satire on Budget Day');
  const [simChannel, setSimChannel] = useState('Satire Desk');
  const [simResult, setSimResult] = useState<{
    classification: ContentClassification;
    evaluation: EvaluationResult | null;
    latency_ms: number;
  } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  };

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const refreshAll = async (opts: { forceSteer?: boolean; exploreOverride?: number } = {}) => {
    if (!token) return;
    const activeExplore = opts.exploreOverride ?? exploreRatio;
    try {
      const [profs, act, plat, feed] = await Promise.all([
        api.listProfiles(),
        api.getActivePreference(),
        api.getPlatformStatus(),
        api.getDiscoveryFeed(12, activeExplore),
      ]);
      setProfiles(profs);
      setActiveState(act.active_state);
      setActiveProfile(act.active_profile);
      setAdapters(plat.adapters);
      setDiscovery(feed);

      // Push live state + Hybrid/MMR/Bandit ranked feed to ALGO Chrome extension bridge
      const syncPayload = {
        apiBase: window.location.origin,
        token,
        activeProfile: act.active_profile,
        activeState: act.active_state,
        profiles: profs,
        discoveryItems: feed.items,
        strictDetox: localStorage.getItem('algo_strict_detox') === '1',
        syncedAt: new Date().toISOString(),
      };
      localStorage.setItem('algo_extension_sync', JSON.stringify(syncPayload));
      window.postMessage(
        { type: 'ALGO_WEB_STATE_SYNC', payload: syncPayload, forceSteer: Boolean(opts.forceSteer) },
        '*',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to sync with ALGO API');
    }
  };

  useEffect(() => {
    if (!token) return;
    refreshAll();
    let cancelled = false;
    let es: EventSource | null = null;
    let retryTimer: number | null = null;
    let retryDelayMs = 2000;

    const connectStream = () => {
      if (cancelled) return;
      api
        .createStreamTicket()
        .then(({ ticket }) => {
          if (cancelled) return;
          es = new EventSource(
            `${API_BASE}/v1/preferences/stream?ticket=${encodeURIComponent(ticket)}`,
          );
          es.onopen = () => {
            retryDelayMs = 2000;
          };
          es.onmessage = () => {
            refreshAll();
          };
          es.onerror = () => {
            // One-time stream tickets cannot be reused on automatic EventSource reconnects;
            // close and mint a fresh ticket with bounded backoff.
            es?.close();
            es = null;
            if (cancelled) return;
            retryTimer = window.setTimeout(() => {
              retryDelayMs = Math.min(30_000, retryDelayMs * 2);
              connectStream();
            }, retryDelayMs);
          };
        })
        .catch(() => {
          if (cancelled) return;
          retryTimer = window.setTimeout(() => {
            retryDelayMs = Math.min(30_000, retryDelayMs * 2);
            connectStream();
          }, retryDelayMs);
        });
    };

    connectStream();
    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      es?.close();
    };
  }, [token]);

  const handleAuthSuccess = (res: { access_token: string; user: User }) => {
    localStorage.setItem('algo_token', res.access_token);
    localStorage.setItem('algo_user', JSON.stringify(res.user));
    setToken(res.access_token);
    setUser(res.user);
    setAuthError(null);
  };

  const handleDemoLogin = async () => {
    try {
      const res = await api.demoLogin();
      handleAuthSuccess(res);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Demo login failed');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res =
        authMode === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, password, display_name: displayName });
      handleAuthSuccess(res);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  const logout = () => {
    localStorage.removeItem('algo_token');
    localStorage.removeItem('algo_user');
    setToken(null);
    setUser(null);
  };

  const activateProfile = async (
    profileId: string,
    durationMinutes: number | null = null,
    source: 'web' | 'voice' = 'web',
  ) => {
    try {
      const res = await api.activatePreference({
        profile_id: profileId,
        duration_minutes: durationMinutes,
        source,
        idempotency_key: `${source}_${profileId}_${Date.now()}`,
      });
      setActiveState(res.active_state);
      setActiveProfile(res.active_profile);
      showToast(
        durationMinutes
          ? `Activated "${res.active_profile.name}" for ${durationMinutes} min (v${res.preference_version})`
          : `Activated "${res.active_profile.name}" (v${res.preference_version})`,
      );
      refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Activation failed');
    }
  };

  const runQuickCommand = async (raw: string, source: 'web' | 'voice' = 'web') => {
    const text = raw.trim().toLowerCase();
    if (!text) return;
    const minMatch = text.match(/(\d+)\s*(min|minute|minutes|m)\b/);
    const duration = minMatch ? Number(minMatch[1]) : null;
    const matched = profiles.find(
      (p) =>
        text.includes(p.name.toLowerCase()) ||
        p.name
          .toLowerCase()
          .split(/\s+/)
          .some((word) => word.length > 3 && text.includes(word)),
    );
    if (!matched) {
      showToast(`No profile matched "${raw}". Try "Switch to Learning for 30 min".`);
      return;
    }
    await activateProfile(matched.profile_id, duration, source);
    setCommandText('');
  };

  const startVoiceCommand = () => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Browser voice not available here — type a command in the bar instead.');
      return;
    }
    const rec = new (SpeechRec as new () => {
      lang: string;
      start: () => void;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
    })();
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setCommandText(transcript);
      runQuickCommand(transcript, 'voice');
    };
    rec.start();
    showToast('Listening... say e.g. "Switch to Comedy for 30 minutes"');
  };

  const saveProfileEdits = async () => {
    if (!editingProfile) return;
    try {
      if (editingProfile.profile_id === 'NEW') {
        await api.createProfile({
          name: editingProfile.name,
          description: editingProfile.description,
          include_rules: editingProfile.include_rules,
          exclude_rules: editingProfile.exclude_rules,
          weights: normalizeWeights(editingProfile.weights),
          languages: editingProfile.languages,
          geography: editingProfile.geography,
        });
        showToast(`Created "${editingProfile.name}"`);
      } else {
        await api.updateProfile(editingProfile.profile_id, {
          name: editingProfile.name,
          description: editingProfile.description,
          include_rules: editingProfile.include_rules,
          exclude_rules: editingProfile.exclude_rules,
          weights: normalizeWeights(editingProfile.weights),
          languages: editingProfile.languages,
          geography: editingProfile.geography,
        });
        showToast(`Saved "${editingProfile.name}"`);
      }
      setEditingProfile(null);
      refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const runSimulator = async (title = simTitle, channel = simChannel) => {
    try {
      const res = await api.classifyContent({ title, channel });
      setSimResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Simulation failed');
    }
  };

  const handleExport = async () => {
    const data = await api.exportAccount();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'algo-account-export.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported your ALGO data');
  };

  if (!token || !user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
          <div className="flex items-center gap-2 text-blue-600 font-bold text-sm uppercase tracking-wider mb-2">
            <Sliders className="w-4 h-4" /> ALGO Control Platform
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">Your Feed. Your Rules.</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">
            One preference brain powering your ALGO Discovery Feed and YouTube browser filter.
          </p>

          <button
            onClick={handleDemoLogin}
            className="w-full mb-5 flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" /> Launch Instant Demo Account
          </button>

          <div className="relative mb-5 text-center">
            <span className="bg-white px-2 text-xs text-slate-400 relative z-10">
              or {authMode === 'login' ? 'sign in' : 'create an account'}
            </span>
            <div className="absolute inset-x-0 top-1/2 border-t border-slate-200" />
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === 'register' && (
              <input
                type="text"
                required
                placeholder="Display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            )}
            <input
              type="email"
              required
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password (min 8 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {authError && <p className="text-xs text-rose-600 font-medium">{authError}</p>}
            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              {authMode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <button
            onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
            className="w-full mt-4 text-xs text-blue-600 hover:underline cursor-pointer"
          >
            {authMode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    );
  }

  const updateActiveLocale = async (nextLang: string, nextPlace: string) => {
    if (!activeProfile) return;
    try {
      await api.updateProfile(activeProfile.profile_id, {
        languages: nextLang === 'Any' ? [] : [nextLang],
        geography: nextPlace === 'Global' ? [] : [nextPlace],
      });
      showToast(`Updated ${activeProfile.name} -> ${nextLang} / ${nextPlace} (synced to YouTube)`);
      await refreshAll({ forceSteer: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update language/place');
    }
  };

  const suggestedQuickName = () => {
    if (!activeProfile) return 'My Custom Mode';
    const lang = activeProfile.languages[0];
    const place = activeProfile.geography[0];
    const baseGenre = activeProfile.name.split('•')[0].trim();
    const parts = [lang, baseGenre].filter(Boolean).join(' ');
    return place ? `${parts} (${place})` : parts || activeProfile.name;
  };

  const openQuickSave = () => {
    setQuickSaveName(suggestedQuickName());
    setQuickSaveOpen(true);
  };

  const handleQuickCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProfile || quickSaving) return;
    const name = quickSaveName.trim() || suggestedQuickName();
    setQuickSaving(true);
    try {
      const lang = activeProfile.languages[0] || 'Any';
      const place = activeProfile.geography[0] || 'Global';
      const created = await api.createProfile({
        name,
        description: `${activeProfile.name} • ${lang} • ${place}`,
        include_rules: activeProfile.include_rules,
        exclude_rules: activeProfile.exclude_rules,
        weights: activeProfile.weights,
        languages: activeProfile.languages,
        geography: activeProfile.geography,
        default_duration_min: null,
      });
      await api.activatePreference({
        profile_id: created.profile_id,
        source: 'web',
        idempotency_key: `quick_create_${created.profile_id}_${Date.now()}`,
      });
      setQuickSaveOpen(false);
      setQuickSaveName('');
      showToast(`Created "${created.name}" & synced to YouTube!`);
      await refreshAll({ forceSteer: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create profile');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSyncYouTubeNow = async () => {
    if (!activeProfile) return;
    await refreshAll({ forceSteer: true });
    showToast(`Synced "${activeProfile.name}" to YouTube!`);
  };

  const handlePlayVideo = (item: DiscoveryItem) => {
    setPlayingVideo(item);
    api
      .submitFeedback({
        content_key: item.video_id,
        title: item.title,
        creator: item.channel,
        reported_labels: [item.category, item.subcategory],
        action: 'watched',
      })
      .catch(() => {});
  };

  const handleExploreChange = async (nextRatio: number) => {
    setExploreRatio(nextRatio);
    localStorage.setItem('algo_explore_ratio', String(nextRatio));
    await refreshAll({ exploreOverride: nextRatio });
  };

  const handleToggleStrictDetox = async () => {
    const next = !strictDetox;
    setStrictDetox(next);
    localStorage.setItem('algo_strict_detox', next ? '1' : '0');
    await refreshAll({ forceSteer: false });
    showToast(
      next
        ? 'Strict Detox ON: Shorts & YouTube sidebar distractions hidden'
        : 'Strict Detox OFF: normal YouTube layout restored',
    );
  };

  const handleClearLearned = async (scope: 'active' | 'all') => {
    try {
      const res = await api.clearLearnedRules({ scope });
      showToast(
        `Cleared ${res.cleared_creators} learned creator rule(s) & ${res.cleared_feedback} feedback item(s)`,
      );
      await refreshAll({ forceSteer: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to clear learned rules');
    }
  };

  const handleFactoryReset = async () => {
    try {
      await api.factoryResetAlgorithm();
      setConfirmFactoryReset(false);
      showToast('ALGO reset to clean Comedy, Drama, Rom-Coms & Sitcoms defaults!');
      await refreshAll({ forceSteer: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Factory reset failed');
    }
  };

  const remaining = formatRemaining(activeState?.expires_at ?? null, nowMs);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-slate-950 text-white sticky top-0 z-30 border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center font-black text-lg">
              A
            </div>
            <div>
              <div className="font-extrabold tracking-tight leading-none">ALGO</div>
              <div className="text-[11px] text-slate-400">Your Feed. Your Rules.</div>
            </div>
          </div>

          {/* Voice / Text Quick Command Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runQuickCommand(commandText, 'web');
            }}
            className="flex-1 max-w-md flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5"
          >
            <input
              type="text"
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              placeholder='Quick switch: "Learning for 30 min"...'
              className="bg-transparent text-xs text-white placeholder-slate-400 flex-1 outline-none"
            />
            <button
              type="button"
              onClick={startVoiceCommand}
              title="Voice command"
              className="p-1 rounded hover:bg-slate-800 text-blue-400 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-300 hidden sm:inline">{user.display_name}</span>
            <button
              onClick={logout}
              className="rounded-md border border-slate-700 px-2.5 py-1 hover:bg-slate-800 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Active Mode Banner */}
      {activeProfile && activeState && (
        <div className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">
                    Active Mode:
                  </span>
                  <span className="font-bold text-slate-900">{activeProfile.name}</span>
                  <span className="text-[11px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                    v{activeState.version}
                  </span>
                  {remaining && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-xs font-semibold">
                      <Clock className="w-3 h-3" /> {remaining} left
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">{activeProfile.description}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {profiles.map((p) => (
                <button
                  key={p.profile_id}
                  onClick={() => activateProfile(p.profile_id, null)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    p.profile_id === activeProfile.profile_id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {p.name}
                </button>
              ))}
              <select
                aria-label="Language"
                value={activeProfile.languages[0] || 'Any'}
                onChange={(e) =>
                  updateActiveLocale(e.target.value, activeProfile.geography[0] || 'Global')
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    Lang: {lang}
                  </option>
                ))}
              </select>
              <select
                aria-label="Place"
                value={activeProfile.geography[0] || 'Global'}
                onChange={(e) =>
                  updateActiveLocale(activeProfile.languages[0] || 'Any', e.target.value)
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {PLACE_OPTIONS.map((place) => (
                  <option key={place} value={place}>
                    Place: {place}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={openQuickSave}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Create Profile
              </button>
              <button
                type="button"
                onClick={handleSyncYouTubeNow}
                title="Update open YouTube tab immediately with this Genre, Language & Place"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition cursor-pointer"
              >
                <Tv className="w-3.5 h-3.5" /> Update YouTube
              </button>
              {remaining && (
                <button
                  onClick={async () => {
                    await api.resetPreference();
                    showToast('Restored previous profile');
                    refreshAll();
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 cursor-pointer"
                >
                  End Timer
                </button>
              )}
            </div>
          </div>

          {quickSaveOpen && (
            <form
              onSubmit={handleQuickCreateProfile}
              className="max-w-6xl mx-auto px-4 pb-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5"
            >
              <span className="text-xs font-semibold text-slate-600">
                Save current selection as a profile:
              </span>
              <input
                type="text"
                autoFocus
                required
                value={quickSaveName}
                onChange={(e) => setQuickSaveName(e.target.value)}
                placeholder="e.g. Telugu Sitcoms (Hyderabad)"
                className="flex-1 min-w-[200px] max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={quickSaving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {quickSaving ? 'Saving...' : 'Save & Update YouTube'}
              </button>
              <button
                type="button"
                onClick={() => setQuickSaveOpen(false)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
            </form>
          )}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="max-w-6xl mx-auto px-4 pt-5">
        <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
          {[
            { id: 'discovery', label: 'ALGO Discovery Feed', icon: Tv },
            { id: 'profiles', label: 'Profiles & Weights', icon: Sliders },
            { id: 'reset', label: 'Reset & Detox', icon: RefreshCw },
            { id: 'simulator', label: '7-Rank Rule Simulator', icon: Filter },
            { id: 'platforms', label: 'Platform Status & Privacy', icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* TAB 1: ALGO DISCOVERY FEED */}
        {tab === 'discovery' && discovery && (
          <div className="space-y-5">
            {/* Futuristic Neural Ranking Cockpit */}
            <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-5 shadow-lg border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-200">
                      <Sparkles className="w-3 h-3" /> Hybrid + MMR + UCB1 Bandit
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                      Live Neural Ranking
                    </span>
                  </div>
                  <h2 className="font-extrabold text-lg mt-2">
                    ALGO Discovery Feed &mdash; {discovery.profile_name}
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {discovery.source === 'youtube_api' || discovery.source === 'youtube_live'
                      ? `Live YouTube stream (${discovery.query_used || discovery.profile_name}) • `
                      : 'ALGO Discovery stream • '}
                    <strong>{discovery.filtered_out_count ?? 0}</strong> blocked removed &bull;{' '}
                    <strong>{new Set(discovery.items.map((i) => i.channel)).size}/{discovery.items.length}</strong>{' '}
                    unique creators (MMR anti-repeat)
                  </p>
                </div>

                {/* Live Match vs. Discovery Slider */}
                <div className="min-w-[240px] rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-sky-300">
                      {Math.round((1 - exploreRatio) * 100)}% Core Match
                    </span>
                    <span className="text-fuchsia-300">
                      {Math.round(exploreRatio * 100)}% Discovery
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={5}
                    value={Math.round(exploreRatio * 100)}
                    onChange={(e) => handleExploreChange(Number(e.target.value) / 100)}
                    className="w-full accent-indigo-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Laser Focused</span>
                    <span>80/20 Balanced</span>
                    <span>Max Discovery</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {discovery.items.map((item) => (
                <div
                  key={item.video_id}
                  className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
                >
                  <div
                    onClick={() => handlePlayVideo(item)}
                    className="relative aspect-video bg-slate-900 cursor-pointer group"
                  >
                    <img
                      src={item.thumbnail_url}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:opacity-85 transition"
                    />
                    {item.ranking && (
                      <span
                        className={`absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow ${
                          item.ranking.bucket === 'explore'
                            ? 'bg-fuchsia-600/95 text-white'
                            : 'bg-emerald-600/95 text-white'
                        }`}
                      >
                        {item.ranking.bucket === 'explore'
                          ? `Discovery • ${item.ranking.final_score}%`
                          : `${item.ranking.final_score}% Match`}
                      </span>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-slate-950/80 text-white flex items-center justify-center group-hover:scale-110 transition">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </div>
                    </div>
                    <span className="absolute bottom-2 right-2 bg-slate-950/85 text-white text-[11px] font-mono px-1.5 py-0.5 rounded">
                      {item.duration}
                    </span>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                        <span className="text-[11px] font-semibold uppercase tracking-wide bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                          {item.subcategory.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded">
                          Rank {item.evaluation.matched_rule.rank}: {item.evaluation.decision}
                        </span>
                      </div>
                      <h3 className="font-bold text-sm text-slate-900 line-clamp-2">{item.title}</h3>
                      <p className="text-xs text-slate-500 mt-1">{item.channel}</p>
                      {item.ranking ? (
                        <div className="mt-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100 space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-700">
                            Why: {item.ranking.reasons.join(' • ')}
                          </div>
                          <div className="grid grid-cols-4 gap-1 text-[10px] font-mono text-slate-500">
                            <span>INT {item.ranking.intent_score}</span>
                            <span>AFF {item.ranking.affinity_score}</span>
                            <span>FRS {item.ranking.freshness_score}</span>
                            <span>UCB +{item.ranking.exploration_bonus}</span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 mt-2 bg-slate-50 p-2 rounded border border-slate-100">
                          {item.evaluation.matched_rule.explanation}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                      <button
                        onClick={() => handlePlayVideo(item)}
                        className="text-blue-600 font-semibold hover:underline cursor-pointer"
                      >
                        Watch
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={async () => {
                            await api.submitFeedback({
                              content_key: item.video_id,
                              title: item.title,
                              creator: item.channel,
                              reported_labels: [item.category, item.subcategory],
                              action: 'allow_similar',
                            });
                            showToast(`Prioritising "${item.channel}"`);
                            refreshAll();
                          }}
                          className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                        >
                          + More
                        </button>
                        <button
                          onClick={async () => {
                            await api.submitFeedback({
                              content_key: item.video_id,
                              title: item.title,
                              creator: item.channel,
                              reported_labels: [item.category, item.subcategory],
                              action: 'hide_similar',
                            });
                            showToast(`Blocked "${item.channel}" in ${activeProfile?.name}`);
                            refreshAll();
                          }}
                          className="text-rose-600 font-semibold hover:underline cursor-pointer"
                        >
                          Never show
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: PROFILES & WEIGHTS */}
        {tab === 'profiles' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-slate-900">Saved Preference Profiles</h2>
              <button
                onClick={() =>
                  setEditingProfile({
                    profile_id: 'NEW',
                    user_id: user.user_id,
                    name: 'Custom Profile',
                    description: '',
                    include_rules: { categories: ['education'], subcategories: [], keywords: [], creators: [] },
                    exclude_rules: { categories: ['politics'], subcategories: ['celebrity'], keywords: ['clickbait'], creators: [] },
                    weights: { education: 60, music: 40 },
                    languages: ['en'],
                    geography: [],
                    default_duration_min: null,
                    created_at: '',
                    updated_at: '',
                  })
                }
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> New Profile
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {profiles.map((p) => {
                const isActive = p.profile_id === activeProfile?.profile_id;
                return (
                  <div
                    key={p.profile_id}
                    className={`rounded-xl bg-white border p-5 space-y-3 ${
                      isActive ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 flex items-center gap-2">
                          {p.name}
                          {isActive && (
                            <span className="text-[11px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                              Active
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">{p.description}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setEditingProfile(structuredClone(p))}
                          className="text-xs px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          onClick={async () => {
                            await api.duplicateProfile(p.profile_id);
                            showToast(`Duplicated "${p.name}"`);
                            refreshAll();
                          }}
                          title="Duplicate"
                          className="p-1.5 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {profiles.length > 1 && (
                          <button
                            onClick={async () => {
                              await api.deleteProfile(p.profile_id);
                              showToast(`Deleted "${p.name}"`);
                              refreshAll();
                            }}
                            title="Delete"
                            className="p-1.5 rounded hover:bg-rose-50 text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs space-y-1.5">
                      <div>
                        <span className="font-semibold text-emerald-700">Include: </span>
                        <span className="text-slate-600">
                          {[...p.include_rules.categories, ...p.include_rules.subcategories].join(', ') || 'Any'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-rose-700">Exclude: </span>
                        <span className="text-slate-600">
                          {[
                            ...p.exclude_rules.categories,
                            ...p.exclude_rules.subcategories,
                            ...p.exclude_rules.keywords.map((k) => `"${k}"`),
                          ].join(', ') || 'None'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded text-[11px] font-semibold">
                          Language: {p.languages[0] || 'Any'}
                        </span>
                        <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded text-[11px] font-semibold">
                          Place: {p.geography[0] || 'Global'}
                        </span>
                        {Object.keys(p.weights).length > 1 &&
                          Object.entries(p.weights).map(([k, v]) => (
                            <span key={k} className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-medium">
                              {k}: {v}%
                            </span>
                          ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => activateProfile(p.profile_id, null)}
                        className="rounded-lg bg-slate-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        Activate Now
                      </button>
                      {[15, 30, 60].map((mins) => (
                        <button
                          key={mins}
                          onClick={() => activateProfile(p.profile_id, mins)}
                          className="rounded-lg bg-slate-100 text-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-200 cursor-pointer"
                        >
                          {mins}m Temp
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: 7-RANK RULE SIMULATOR */}
        {tab === 'simulator' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <h2 className="font-bold text-slate-900">Test Any Video Against Active Rules</h2>
              <p className="text-xs text-slate-500">
                Runs the exact same deterministic <code>@algo/preferences</code> 7-rank precedence engine used by the API and Chrome/Edge extension.
              </p>

              <div className="flex flex-wrap gap-2">
                {[
                  {
                    label: 'Political Satire (Allowed)',
                    title: 'Late Night Monologue: Political Satire on Budget Day',
                    channel: 'Satire Desk',
                  },
                  {
                    label: 'Political News (Blocked)',
                    title: 'Breaking Politics: Senate Hearing Live Election Debate',
                    channel: 'Cable News 24',
                  },
                  {
                    label: 'Celebrity Gossip (Blocked)',
                    title: 'Red Carpet Celebrity Gossip & Drama Clickbait',
                    channel: 'Gossip Wire',
                  },
                  {
                    label: 'Science / Coding (Prioritised)',
                    title: 'Quantum Physics & Neural Networks Explained Visually',
                    channel: '3Blue1Brown',
                  },
                ].map((sample) => (
                  <button
                    key={sample.label}
                    onClick={() => {
                      setSimTitle(sample.title);
                      setSimChannel(sample.channel);
                      runSimulator(sample.title, sample.channel);
                    }}
                    className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg font-medium cursor-pointer"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Video Title</label>
                  <input
                    type="text"
                    value={simTitle}
                    onChange={(e) => setSimTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Channel / Creator</label>
                  <input
                    type="text"
                    value={simChannel}
                    onChange={(e) => setSimChannel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  onClick={() => runSimulator()}
                  className="rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-semibold hover:bg-blue-700 cursor-pointer"
                >
                  Evaluate Now
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <h2 className="font-bold text-slate-900">Evaluation Output</h2>
              {simResult && simResult.evaluation ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-bold uppercase ${
                        simResult.evaluation.decision === 'filter'
                          ? 'bg-rose-100 text-rose-800'
                          : simResult.evaluation.decision === 'prioritise'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {simResult.evaluation.decision}
                    </span>
                    <span className="text-xs text-slate-500">
                      Rank {simResult.evaluation.matched_rule.rank} &bull; {simResult.latency_ms} ms
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    {simResult.evaluation.matched_rule.explanation}
                  </p>
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>
                      <strong>Topics:</strong> {simResult.classification.topics.join(', ') || 'None detected'}
                    </div>
                    <div>
                      <strong>Subtopics:</strong> {simResult.classification.subtopics.join(', ') || 'None detected'}
                    </div>
                    <div>
                      <strong>Recommended Adapter Action:</strong>{' '}
                      <code>{simResult.evaluation.recommended_action}</code>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-400">
                  Click a sample or run an evaluation to inspect ALGO&apos;s deterministic decision.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: ALGORITHM RESET & DETOX */}
        {tab === 'reset' && activeProfile && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Reset ALGO's Own Learned Rules */}
            <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Reset ALGO Rules</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Instantly wipe learned creators, feedback, or custom profiles and sync the clean
                  state to YouTube.
                </p>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">
                    Active Mode: {activeProfile.name}
                  </span>
                  <span className="text-slate-500">
                    {activeProfile.include_rules.creators.length} boosted &bull;{' '}
                    {activeProfile.exclude_rules.creators.length} blocked
                  </span>
                </div>
                {(activeProfile.include_rules.creators.length > 0 ||
                  activeProfile.exclude_rules.creators.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeProfile.include_rules.creators.map((c) => (
                      <span
                        key={`inc-${c}`}
                        className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[11px] font-semibold"
                      >
                        + {c}
                      </span>
                    ))}
                    {activeProfile.exclude_rules.creators.map((c) => (
                      <span
                        key={`exc-${c}`}
                        className="rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[11px] font-semibold"
                      >
                        &times; {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  onClick={() => handleClearLearned('active')}
                  className="w-full flex items-center justify-between rounded-lg border border-slate-300 bg-white px-4 py-3 text-left hover:bg-slate-50 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Clear Learned Creators ({activeProfile.name})
                    </div>
                    <div className="text-xs text-slate-500">
                      Removes + More / Never show creators on this mode only.
                    </div>
                  </div>
                  <RefreshCw className="w-4 h-4 text-blue-600 shrink-0" />
                </button>

                <button
                  onClick={() => handleClearLearned('all')}
                  className="w-full flex items-center justify-between rounded-lg border border-slate-300 bg-white px-4 py-3 text-left hover:bg-slate-50 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Clear Learned Creators (All Modes)
                    </div>
                    <div className="text-xs text-slate-500">
                      Wipes all learned creator rules &amp; feedback across every profile.
                    </div>
                  </div>
                  <RefreshCw className="w-4 h-4 text-amber-600 shrink-0" />
                </button>

                {!confirmFactoryReset ? (
                  <button
                    onClick={() => setConfirmFactoryReset(true)}
                    className="w-full flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-left hover:bg-rose-100 cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-semibold text-rose-800">
                        Full ALGO Factory Reset
                      </div>
                      <div className="text-xs text-rose-700">
                        Restores clean Comedy, Drama, Rom-Coms &amp; Sitcoms starter modes (keeps
                        your account).
                      </div>
                    </div>
                    <Trash2 className="w-4 h-4 text-rose-700 shrink-0" />
                  </button>
                ) : (
                  <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-rose-900">
                      Reset all profiles and learned rules back to clean defaults?
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={handleFactoryReset}
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        Yes, Reset Everything
                      </button>
                      <button
                        onClick={() => setConfirmFactoryReset(false)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Reset Real YouTube Algorithm (3-Step Detox) */}
            <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Reset Your Real YouTube Algorithm (3-Step Detox)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  YouTube&apos;s server-side recommendations come from your Google Watch &amp;
                  Search History. Use these 3 steps to wipe a polluted YouTube feed and re-train it
                  cleanly with ALGO.
                </p>
              </div>

              <div className="space-y-3">
                {/* Step 1 */}
                <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-600">
                    Step 1 &mdash; Wipe YouTube&apos;s Server Memory
                  </div>
                  <p className="text-xs text-slate-600">
                    Open Google&apos;s official YouTube History page and click{' '}
                    <strong>Delete &rarr; Delete all time</strong> (or delete just recent days).
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href="https://myactivity.google.com/product/youtube"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Open Google YouTube History Reset &rarr;
                    </a>
                    <a
                      href="https://www.youtube.com/feed/history"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      YouTube Watch History
                    </a>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="rounded-lg border border-slate-200 p-4 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                      Step 2 &mdash; Strict Detox Mode (Chrome Extension)
                    </div>
                    <p className="text-xs text-slate-600">
                      Hides YouTube Shorts shelves &amp; watch-page sidebar recommendations so stray
                      clicks can&apos;t re-contaminate your fresh algorithm.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleStrictDetox}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                      strictDetox
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    }`}
                  >
                    {strictDetox ? 'Detox: ON' : 'Detox: OFF'}
                  </button>
                </div>

                {/* Step 3 */}
                <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-4 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    Step 3 &mdash; Re-Seed YouTube with Your Clean ALGO Mode
                  </div>
                  <p className="text-xs text-slate-700">
                    Immediately open/steer YouTube to{' '}
                    <strong>
                      {activeProfile.name} ({activeProfile.languages[0] || 'Any'} &bull;{' '}
                      {activeProfile.geography[0] || 'Global'})
                    </strong>{' '}
                    so your first new watches cleanly train YouTube&apos;s fresh algorithm.
                  </p>
                  <button
                    type="button"
                    onClick={handleSyncYouTubeNow}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <Tv className="w-3.5 h-3.5" /> Re-Seed YouTube Now
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: PLATFORMS & PRIVACY */}
        {tab === 'platforms' && (
          <div className="space-y-6">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900">
                <strong>Transparent Capability Policy:</strong> ALGO never claims to rewrite third-party native mobile app ranking algorithms. Each surface below reports its real, verified capability state.
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {adapters.map((a) => (
                <div key={a.adapter_id} className="rounded-xl bg-white border border-slate-200 p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-slate-900">{a.display_name}</h3>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="text-xs text-slate-500">{a.platform} &bull; v{a.version}</p>
                  <p className="text-xs text-slate-700">{a.notes}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-slate-900">Privacy &amp; Account Controls</h3>
                <p className="text-xs text-slate-500">
                  ALGO stores no social media passwords, raw media, or browsing histories. Export or delete your data anytime.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExport}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Export Data (JSON)
                </button>
                <button
                  onClick={async () => {
                    if (!confirm('Permanently delete your ALGO account and all profiles?')) return;
                    await api.deleteAccount();
                    logout();
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Delete Account
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Embedded YouTube Player Modal */}
      {playingVideo && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <div className="font-bold text-sm text-slate-900 truncate pr-4">{playingVideo.title}</div>
              <button
                onClick={() => setPlayingVideo(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              <iframe
                src={playingVideo.embed_url}
                title={playingVideo.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}

      {/* Profile Editor Modal */}
      {editingProfile && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">
                {editingProfile.profile_id === 'NEW' ? 'Create Profile' : `Edit "${editingProfile.name}"`}
              </h3>
              <button onClick={() => setEditingProfile(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Profile Name</label>
                <input
                  value={editingProfile.name}
                  onChange={(e) => setEditingProfile({ ...editingProfile, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <input
                  value={editingProfile.description || ''}
                  onChange={(e) => setEditingProfile({ ...editingProfile, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-emerald-700 mb-1.5">
                Include Categories (click to toggle)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRIMARY_CATEGORIES.map((c) => {
                  const selected = editingProfile.include_rules.categories.includes(c.slug);
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => {
                        const list = selected
                          ? editingProfile.include_rules.categories.filter((x) => x !== c.slug)
                          : [...editingProfile.include_rules.categories, c.slug];
                        setEditingProfile({
                          ...editingProfile,
                          include_rules: { ...editingProfile.include_rules, categories: list },
                        });
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer ${
                        selected ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {c.display_name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-rose-700 mb-1.5">
                Exclude Categories &amp; Subcategories (click to toggle)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[...PRIMARY_CATEGORIES.slice(0, 6), ...SUBCATEGORIES.slice(0, 6)].map((c) => {
                  const isSub = c.parent_id !== null;
                  const target = isSub
                    ? editingProfile.exclude_rules.subcategories
                    : editingProfile.exclude_rules.categories;
                  const selected = target.includes(c.slug);
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => {
                        const next = selected ? target.filter((x) => x !== c.slug) : [...target, c.slug];
                        setEditingProfile({
                          ...editingProfile,
                          exclude_rules: {
                            ...editingProfile.exclude_rules,
                            ...(isSub ? { subcategories: next } : { categories: next }),
                          },
                        });
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer ${
                        selected ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {c.display_name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Exclude Keywords (comma-separated)
              </label>
              <input
                value={editingProfile.exclude_rules.keywords.join(', ')}
                onChange={(e) =>
                  setEditingProfile({
                    ...editingProfile,
                    exclude_rules: {
                      ...editingProfile.exclude_rules,
                      keywords: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                onClick={() => setEditingProfile(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={saveProfileEdits}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                Save Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-medium shadow-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}
    </div>
  );
}
