import type {
  ActivationResponse,
  ActivePreference,
  CategoryDefinition,
  ContentClassification,
  DiscoveryItem,
  EvaluationResult,
  PlatformAdapterInfo,
  PreferenceProfile,
  User,
} from '@algo/shared';

export interface AuthResponse {
  access_token: string;
  user: User;
}

export class AlgoApiClient {
  constructor(
    private baseUrl: string,
    private getToken: () => string | null,
  ) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    if (!res.ok) {
      const text = await res.text();
      let msg = text;
      try {
        const parsed = JSON.parse(text);
        msg = parsed.message || parsed.error || text;
      } catch {
        // plain text error
      }
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
    return res.json() as Promise<T>;
  }

  register(body: {
    email: string;
    password: string;
    display_name: string;
    preferred_language?: string;
    timezone?: string;
  }): Promise<AuthResponse> {
    return this.request('/v1/auth/register', { method: 'POST', body: JSON.stringify(body) });
  }

  login(body: { email: string; password: string }): Promise<AuthResponse> {
    return this.request('/v1/auth/login', { method: 'POST', body: JSON.stringify(body) });
  }

  demoLogin(): Promise<AuthResponse> {
    return this.request('/v1/auth/demo', { method: 'POST' });
  }

  createStreamTicket(): Promise<{ ticket: string; expires_in_sec: number }> {
    return this.request('/v1/preferences/stream-token', { method: 'POST' });
  }

  getTaxonomy(): Promise<{ version: string; categories: CategoryDefinition[] }> {
    return this.request('/v1/taxonomy');
  }

  listProfiles(): Promise<PreferenceProfile[]> {
    return this.request('/v1/profiles');
  }

  createProfile(body: Partial<PreferenceProfile>): Promise<PreferenceProfile> {
    return this.request('/v1/profiles', { method: 'POST', body: JSON.stringify(body) });
  }

  updateProfile(id: string, body: Partial<PreferenceProfile>): Promise<PreferenceProfile> {
    return this.request(`/v1/profiles/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  }

  duplicateProfile(id: string): Promise<PreferenceProfile> {
    return this.request(`/v1/profiles/${id}/duplicate`, { method: 'POST' });
  }

  deleteProfile(id: string): Promise<{ deleted: boolean }> {
    return this.request(`/v1/profiles/${id}`, { method: 'DELETE' });
  }

  getActivePreference(): Promise<{
    active_state: ActivePreference;
    active_profile: PreferenceProfile;
    adapters: Record<string, string>;
  }> {
    return this.request('/v1/preferences/active');
  }

  activatePreference(body: {
    profile_id: string;
    duration_minutes?: number | null;
    source?: 'web' | 'extension' | 'voice' | 'whatsapp' | 'mobile';
    idempotency_key: string;
  }): Promise<ActivationResponse> {
    return this.request('/v1/preferences/activate', { method: 'POST', body: JSON.stringify(body) });
  }

  resetPreference(): Promise<ActivationResponse> {
    return this.request('/v1/preferences/reset', { method: 'POST' });
  }

  clearLearnedRules(body: { profile_id?: string; scope?: 'active' | 'all' } = {}): Promise<{
    cleared_creators: number;
    cleared_feedback: number;
    active_profile: PreferenceProfile;
    active_state: ActivePreference;
  }> {
    return this.request('/v1/preferences/clear-learned', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  factoryResetAlgorithm(): Promise<{
    reset: boolean;
    profiles: PreferenceProfile[];
    active_profile: PreferenceProfile;
    active_state: ActivePreference;
  }> {
    return this.request('/v1/preferences/factory-reset', { method: 'POST' });
  }

  getDiscoveryFeed(
    limit = 16,
    explore = 0.2,
  ): Promise<{
    profile_name: string;
    query_used?: string;
    ranking_engine?: string;
    explore_ratio?: number;
    weights_used: Record<string, number>;
    slot_allocation: Record<string, number>;
    source: 'youtube_api' | 'youtube_live' | 'curated_catalog';
    filtered_out_count?: number;
    items: DiscoveryItem[];
  }> {
    return this.request(`/v1/discovery/feed?limit=${limit}&explore=${explore}`);
  }

  getPlatforms(): Promise<PlatformAdapterInfo[]> {
    return this.request('/v1/platforms');
  }

  getPlatformStatus(): Promise<{
    preference_version: number;
    last_synced_at: string;
    adapters: PlatformAdapterInfo[];
  }> {
    return this.request('/v1/platforms/status');
  }

  classifyContent(body: {
    title: string;
    channel?: string;
    tags?: string[];
    language?: string;
    geography?: string;
  }): Promise<{
    classification: ContentClassification;
    evaluation: EvaluationResult | null;
    classifier_source?: string;
    latency_ms: number;
  }> {
    return this.request('/v1/content/classify', { method: 'POST', body: JSON.stringify(body) });
  }

  submitFeedback(body: {
    content_key: string;
    title: string;
    creator?: string;
    reported_labels: string[];
    action: 'misclassified' | 'hide_similar' | 'allow_similar' | 'watched';
    notes?: string;
  }): Promise<{ saved: boolean; feedback_id: string; profile_updated?: boolean }> {
    return this.request('/v1/content/feedback', { method: 'POST', body: JSON.stringify(body) });
  }

  exportAccount(): Promise<Record<string, unknown>> {
    return this.request('/v1/account/export');
  }

  deleteAccount(): Promise<{ deleted: boolean }> {
    return this.request('/v1/account', { method: 'DELETE' });
  }
}
