import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { Subject } from 'rxjs';
import type {
  ActivationResponse,
  ActivationSource,
  ActivePreference,
  AdapterStatus,
  DiscoveryItem,
  PlatformAdapterInfo,
  PreferenceProfile,
  User,
} from '@algo/shared';
import { CATEGORIES, TAXONOMY_VERSION, classifyMetadataDeterministic } from '@algo/taxonomy';
import {
  allocateWeightedSlots,
  evaluateContent,
  normalizeWeights,
  rankDiscoveryFeed,
} from '@algo/preferences';
import {
  activatePreferenceSchema,
  classifyRequestSchema,
  createProfileSchema,
  feedbackSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '@algo/validation';
import { StorageService, StoredUser } from './storage.service';
import { signAccessToken } from './auth.guard';
import { CURATED_YOUTUBE_CATALOG } from './catalog.data';
import { YouTubeDiscoveryService } from './youtube-discovery.service';
import { AiClassifierService } from './ai-classifier.service';

export interface PreferenceStreamEvent {
  user_id: string;
  active_state: ActivePreference;
  active_profile: PreferenceProfile;
  adapters: Record<string, AdapterStatus>;
}

@Injectable()
export class AlgoService implements OnModuleInit, OnModuleDestroy {
  public readonly stream$ = new Subject<PreferenceStreamEvent>();
  private expiryTimer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(YouTubeDiscoveryService)
    private readonly youtubeDiscovery: YouTubeDiscoveryService = new YouTubeDiscoveryService(),
    @Inject(AiClassifierService)
    private readonly aiClassifier: AiClassifierService = new AiClassifierService(),
  ) {}

  onModuleInit(): void {
    this.expiryTimer = setInterval(() => {
      this.sweepExpiredTemporaryProfiles();
    }, 5000);
    this.expiryTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.expiryTimer) clearInterval(this.expiryTimer);
  }

  private toPublicUser(u: StoredUser): User {
    const { password_hash: _ignored, ...pub } = u;
    return pub;
  }

  private seedStarterProfiles(userId: string): PreferenceProfile[] {
    const now = new Date().toISOString();
    const starters: PreferenceProfile[] = [
      {
        profile_id: `prof_${crypto.randomUUID().slice(0, 8)}`,
        user_id: userId,
        name: 'Comedy',
        description: 'Pure stand-up comedy, sketches, and satire — tailored by your language & place.',
        is_template: true,
        include_rules: {
          categories: ['entertainment'],
          subcategories: ['comedy', 'political_satire'],
          keywords: ['standup', 'comedy', 'sketch'],
          creators: [],
        },
        exclude_rules: {
          categories: ['politics', 'news'],
          subcategories: ['political_news', 'celebrity'],
          keywords: ['clickbait', 'breaking politics'],
          creators: [],
        },
        weights: { comedy: 100 },
        languages: ['English'],
        geography: ['India'],
        default_duration_min: null,
        created_at: now,
        updated_at: now,
      },
      {
        profile_id: `prof_${crypto.randomUUID().slice(0, 8)}`,
        user_id: userId,
        name: 'Drama',
        description: 'Gripping drama, short films, and web series — filtered by language & place.',
        is_template: true,
        include_rules: {
          categories: ['entertainment', 'emotional'],
          subcategories: ['drama'],
          keywords: ['drama', 'short film', 'web series'],
          creators: [],
        },
        exclude_rules: {
          categories: ['politics', 'news'],
          subcategories: ['political_news', 'celebrity'],
          keywords: ['clickbait', 'gossip'],
          creators: [],
        },
        weights: { drama: 100 },
        languages: ['English'],
        geography: ['India'],
        default_duration_min: null,
        created_at: now,
        updated_at: now,
      },
      {
        profile_id: `prof_${crypto.randomUUID().slice(0, 8)}`,
        user_id: userId,
        name: 'Rom-Coms',
        description: 'Feel-good romantic comedies and light-hearted love stories by language & place.',
        is_template: true,
        include_rules: {
          categories: ['entertainment'],
          subcategories: ['romcoms', 'comedy'],
          keywords: ['romcom', 'romantic comedy', 'love story'],
          creators: [],
        },
        exclude_rules: {
          categories: ['politics', 'news'],
          subcategories: ['political_news', 'celebrity'],
          keywords: ['clickbait', 'gossip'],
          creators: [],
        },
        weights: { romcoms: 100 },
        languages: ['English'],
        geography: ['India'],
        default_duration_min: null,
        created_at: now,
        updated_at: now,
      },
      {
        profile_id: `prof_${crypto.randomUUID().slice(0, 8)}`,
        user_id: userId,
        name: 'Sitcoms',
        description: 'Classic & modern sitcoms, comedy episodes, and office humor by language & place.',
        is_template: true,
        include_rules: {
          categories: ['entertainment'],
          subcategories: ['sitcoms', 'comedy'],
          keywords: ['sitcom', 'comedy series', 'funny episode'],
          creators: [],
        },
        exclude_rules: {
          categories: ['politics', 'news'],
          subcategories: ['political_news', 'celebrity'],
          keywords: ['clickbait', 'gossip'],
          creators: [],
        },
        weights: { sitcoms: 100 },
        languages: ['English'],
        geography: ['USA'],
        default_duration_min: null,
        created_at: now,
        updated_at: now,
      },
    ];

    for (const p of starters) {
      this.storage.db.profiles[p.profile_id] = p;
    }

    this.storage.db.activePreferences[userId] = {
      user_id: userId,
      profile_id: starters[0].profile_id,
      previous_profile_id: null,
      source: 'web',
      activated_at: now,
      expires_at: null,
      version: 1,
    };
    this.storage.persist();
    return starters;
  }

  async register(raw: unknown): Promise<{ access_token: string; user: User }> {
    const parsed = registerSchema.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const email = parsed.data.email.toLowerCase();
    const existing = Object.values(this.storage.db.users).find(
      (u) => u.email.toLowerCase() === email && u.status === 'active',
    );
    if (existing) {
      throw new BadRequestException('An account with this email already exists');
    }

    const userId = `usr_${crypto.randomUUID().slice(0, 12)}`;
    const hash = await bcrypt.hash(parsed.data.password, 10);
    const user: StoredUser = {
      user_id: userId,
      email,
      display_name: parsed.data.display_name,
      preferred_language: parsed.data.preferred_language,
      timezone: parsed.data.timezone,
      status: 'active',
      created_at: new Date().toISOString(),
      password_hash: hash,
    };

    this.storage.db.users[userId] = user;
    this.seedStarterProfiles(userId);
    this.storage.persist();

    return {
      access_token: signAccessToken(userId, email),
      user: this.toPublicUser(user),
    };
  }

  async login(raw: unknown): Promise<{ access_token: string; user: User }> {
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const email = parsed.data.email.toLowerCase();
    const user = Object.values(this.storage.db.users).find(
      (u) => u.email.toLowerCase() === email && u.status === 'active',
    );
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const ok = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!ok) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return {
      access_token: signAccessToken(user.user_id, user.email),
      user: this.toPublicUser(user),
    };
  }

  async demoLogin(): Promise<{ access_token: string; user: User }> {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Demo login is disabled in production.');
    }
    const demoEmail = 'demo@algo.app';
    let user = Object.values(this.storage.db.users).find(
      (u) => u.email === demoEmail && u.status === 'active',
    );
    if (!user) {
      const userId = 'usr_demo_algo';
      const ephemeralPassword = crypto.randomBytes(32).toString('hex');
      user = {
        user_id: userId,
        email: demoEmail,
        display_name: 'ALGO Local Demo',
        preferred_language: 'en',
        timezone: 'America/Toronto',
        status: 'active',
        created_at: new Date().toISOString(),
        password_hash: await bcrypt.hash(ephemeralPassword, 10),
      };
      this.storage.db.users[userId] = user;
      this.seedStarterProfiles(userId);
      this.storage.persist();
    }
    return {
      access_token: signAccessToken(user.user_id, user.email),
      user: this.toPublicUser(user),
    };
  }

  getTaxonomy() {
    return { version: TAXONOMY_VERSION, categories: CATEGORIES };
  }

  listProfiles(userId: string): PreferenceProfile[] {
    return Object.values(this.storage.db.profiles)
      .filter((p) => p.user_id === userId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  getProfile(userId: string, profileId: string): PreferenceProfile {
    const profile = this.storage.db.profiles[profileId];
    if (!profile || profile.user_id !== userId) {
      throw new NotFoundException('Profile not found');
    }
    return profile;
  }

  createProfile(userId: string, raw: unknown): PreferenceProfile {
    const parsed = createProfileSchema.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const now = new Date().toISOString();
    const profile: PreferenceProfile = {
      profile_id: `prof_${crypto.randomUUID().slice(0, 8)}`,
      user_id: userId,
      name: parsed.data.name,
      description: parsed.data.description,
      include_rules: parsed.data.include_rules,
      exclude_rules: parsed.data.exclude_rules,
      weights: normalizeWeights(parsed.data.weights),
      languages: parsed.data.languages,
      geography: parsed.data.geography,
      default_duration_min: parsed.data.default_duration_min ?? null,
      created_at: now,
      updated_at: now,
    };
    this.storage.db.profiles[profile.profile_id] = profile;
    this.storage.persist();
    return profile;
  }

  updateProfile(userId: string, profileId: string, raw: unknown): PreferenceProfile {
    const existing = this.getProfile(userId, profileId);
    const parsed = updateProfileSchema.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const updated: PreferenceProfile = {
      ...existing,
      ...parsed.data,
      weights:
        parsed.data.weights !== undefined
          ? normalizeWeights(parsed.data.weights)
          : existing.weights,
      updated_at: new Date().toISOString(),
    };
    this.storage.db.profiles[profileId] = updated;
    this.storage.persist();

    const active = this.storage.db.activePreferences[userId];
    if (active && active.profile_id === profileId) {
      active.version += 1;
      this.storage.persist();
      this.emitUpdate(userId);
    }
    return updated;
  }

  duplicateProfile(userId: string, profileId: string): PreferenceProfile {
    const source = this.getProfile(userId, profileId);
    const now = new Date().toISOString();
    const copy: PreferenceProfile = {
      ...structuredClone(source),
      profile_id: `prof_${crypto.randomUUID().slice(0, 8)}`,
      name: `${source.name} (Copy)`,
      is_template: false,
      created_at: now,
      updated_at: now,
    };
    this.storage.db.profiles[copy.profile_id] = copy;
    this.storage.persist();
    return copy;
  }

  deleteProfile(userId: string, profileId: string): { deleted: boolean } {
    this.getProfile(userId, profileId);
    const all = this.listProfiles(userId);
    if (all.length <= 1) {
      throw new BadRequestException('Cannot delete your last remaining profile');
    }
    delete this.storage.db.profiles[profileId];

    const active = this.storage.db.activePreferences[userId];
    if (active && active.profile_id === profileId) {
      const fallback = all.find((p) => p.profile_id !== profileId)!;
      active.profile_id = fallback.profile_id;
      active.previous_profile_id = null;
      active.expires_at = null;
      active.version += 1;
      this.emitUpdate(userId);
    }
    this.storage.persist();
    return { deleted: true };
  }

  /**
   * Idempotent expiry sweep: restores previous_profile_id only if expires_at has passed
   * and no newer explicit activation superseded it.
   */
  sweepExpiredTemporaryProfiles(nowMs = Date.now()): number {
    let restored = 0;
    for (const [userId, state] of Object.entries(this.storage.db.activePreferences)) {
      if (!state.expires_at) continue;
      if (Date.parse(state.expires_at) <= nowMs) {
        const targetId =
          state.previous_profile_id && this.storage.db.profiles[state.previous_profile_id]
            ? state.previous_profile_id
            : this.listProfiles(userId)[0]?.profile_id;

        if (targetId) {
          this.storage.db.activePreferences[userId] = {
            user_id: userId,
            profile_id: targetId,
            previous_profile_id: null,
            source: 'system_restore',
            activated_at: new Date(nowMs).toISOString(),
            expires_at: null,
            version: state.version + 1,
          };
          restored += 1;
          this.emitUpdate(userId);
        }
      }
    }
    if (restored > 0) this.storage.persist();
    return restored;
  }

  getActivePreference(userId: string) {
    this.sweepExpiredTemporaryProfiles();
    let state = this.storage.db.activePreferences[userId];
    if (!state) {
      const profiles = this.listProfiles(userId);
      const first = profiles[0] ?? this.seedStarterProfiles(userId)[0];
      state = {
        user_id: userId,
        profile_id: first.profile_id,
        previous_profile_id: null,
        source: 'web',
        activated_at: new Date().toISOString(),
        expires_at: null,
        version: 1,
      };
      this.storage.db.activePreferences[userId] = state;
      this.storage.persist();
    }
    const profile = this.getProfile(userId, state.profile_id);
    return {
      active_state: state,
      active_profile: profile,
      adapters: this.getAdapterStatusMap(userId),
    };
  }

  activatePreference(userId: string, raw: unknown): ActivationResponse {
    this.sweepExpiredTemporaryProfiles();
    const parsed = activatePreferenceSchema.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { profile_id, duration_minutes, source, idempotency_key } = parsed.data;
    const cacheKey = `${userId}:${idempotency_key}`;
    if (this.storage.db.idempotencyCache[cacheKey]) {
      return this.storage.db.idempotencyCache[cacheKey];
    }

    const profile = this.getProfile(userId, profile_id);
    const current = this.storage.db.activePreferences[userId];
    const now = Date.now();
    const expiresAt =
      duration_minutes && duration_minutes > 0
        ? new Date(now + duration_minutes * 60_000).toISOString()
        : null;

    // Preserve previous permanent profile when entering a temporary mode
    const previousProfileId = expiresAt
      ? current?.expires_at
        ? current.previous_profile_id
        : current?.profile_id ?? null
      : null;

    const nextState: ActivePreference = {
      user_id: userId,
      profile_id: profile.profile_id,
      previous_profile_id: previousProfileId,
      source: source as ActivationSource,
      activated_at: new Date(now).toISOString(),
      expires_at: expiresAt,
      version: (current?.version ?? 0) + 1,
    };

    this.storage.db.activePreferences[userId] = nextState;
    this.storage.db.activationEvents.push({
      event_id: `evt_${crypto.randomUUID().slice(0, 8)}`,
      user_id: userId,
      source: source as ActivationSource,
      requested_profile_id: profile_id,
      result: 'preference_saved',
      idempotency_key,
      created_at: nextState.activated_at,
    });

    const response: ActivationResponse = {
      success: true,
      active_profile: profile,
      active_state: nextState,
      preference_version: nextState.version,
      status: 'preference_saved',
      adapters: this.getAdapterStatusMap(userId),
    };

    this.storage.db.idempotencyCache[cacheKey] = response;
    this.storage.persist();
    this.emitUpdate(userId);
    return response;
  }

  resetPreference(userId: string): ActivationResponse {
    const current = this.storage.db.activePreferences[userId];
    const targetId =
      current?.previous_profile_id && this.storage.db.profiles[current.previous_profile_id]
        ? current.previous_profile_id
        : this.listProfiles(userId)[0]?.profile_id;

    if (!targetId) {
      throw new NotFoundException('No profile available to restore');
    }
    return this.activatePreference(userId, {
      profile_id: targetId,
      duration_minutes: null,
      source: 'web',
      idempotency_key: `reset_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`,
    });
  }

  clearLearnedRules(
    userId: string,
    opts: { profile_id?: string; scope?: 'active' | 'all' } = {},
  ): {
    cleared_creators: number;
    cleared_feedback: number;
    active_profile: PreferenceProfile;
    active_state: ActivePreference;
  } {
    const active = this.storage.db.activePreferences[userId];
    const targetProfiles =
      opts.scope === 'all'
        ? this.listProfiles(userId)
        : [this.getProfile(userId, opts.profile_id || active?.profile_id || this.listProfiles(userId)[0]?.profile_id)];

    let clearedCreators = 0;
    const now = new Date().toISOString();
    for (const p of targetProfiles) {
      clearedCreators += p.include_rules.creators.length + p.exclude_rules.creators.length;
      p.include_rules.creators = [];
      p.exclude_rules.creators = [];
      p.updated_at = now;
    }

    const beforeFeedback = this.storage.db.feedback.length;
    this.storage.db.feedback = this.storage.db.feedback.filter((f) => f.user_id !== userId);
    const clearedFeedback = beforeFeedback - this.storage.db.feedback.length;
    if (this.storage.db.banditStats) {
      delete this.storage.db.banditStats[userId];
    }

    if (active) {
      active.version += 1;
    }
    this.storage.persist();
    this.emitUpdate(userId);

    const current = this.getActivePreference(userId);
    return {
      cleared_creators: clearedCreators,
      cleared_feedback: clearedFeedback,
      active_profile: current.active_profile,
      active_state: current.active_state,
    };
  }

  factoryResetAlgorithm(userId: string): {
    reset: boolean;
    profiles: PreferenceProfile[];
    active_profile: PreferenceProfile;
    active_state: ActivePreference;
  } {
    const prevVersion = this.storage.db.activePreferences[userId]?.version ?? 0;

    for (const [pid, prof] of Object.entries(this.storage.db.profiles)) {
      if (prof.user_id === userId) {
        delete this.storage.db.profiles[pid];
      }
    }
    this.storage.db.feedback = this.storage.db.feedback.filter((f) => f.user_id !== userId);
    this.storage.db.activationEvents = this.storage.db.activationEvents.filter(
      (e) => e.user_id !== userId,
    );
    delete this.storage.db.activePreferences[userId];
    if (this.storage.db.banditStats) {
      delete this.storage.db.banditStats[userId];
    }

    this.seedStarterProfiles(userId);
    const active = this.storage.db.activePreferences[userId];
    if (active) {
      active.version = prevVersion + 1;
    }
    this.storage.persist();
    this.emitUpdate(userId);

    const current = this.getActivePreference(userId);
    return {
      reset: true,
      profiles: this.listProfiles(userId),
      active_profile: current.active_profile,
      active_state: current.active_state,
    };
  }

  recordExtensionHeartbeat(userId: string): { ok: boolean; synced_at: string } {
    const now = new Date().toISOString();
    this.storage.db.extensionHeartbeats[userId] = now;
    this.storage.persist();
    return { ok: true, synced_at: now };
  }

  getPlatformAdapters(userId?: string): PlatformAdapterInfo[] {
    const lastExt = userId ? this.storage.db.extensionHeartbeats[userId] : undefined;
    const extRecentlyActive =
      lastExt && Date.now() - Date.parse(lastExt) < 10 * 60_000;

    return [
      {
        adapter_id: 'algo_discovery_web',
        platform: 'ALGO Discovery (YouTube Data API v3)',
        display_name: 'ALGO Discovery Feed',
        version: '1.0.0',
        capabilities: ['weighted_mix', 'category_filter', 'keyword_filter', 'mobile_browser_ready'],
        status: 'filtering_active',
        notes: 'Applies exact weighted category percentages and include/exclude rules on any desktop or mobile browser.',
        policy_reviewed_at: '2026-12-13',
      },
      {
        adapter_id: 'youtube_browser',
        platform: 'YouTube (Chrome / Edge Extension)',
        display_name: 'YouTube Desktop Browser',
        version: '1.0.0',
        capabilities: ['dom_metadata_filter', 'local_offline_cache', 'sub_50ms_pass'],
        status: extRecentlyActive ? 'filtering_active' : 'filtering_supported',
        notes: extRecentlyActive
          ? 'Extension connected and actively filtering visible YouTube cards locally.'
          : 'Supported via ALGO Chrome/Edge MV3 extension (apps/extension/dist). Load unpacked to activate.',
        policy_reviewed_at: '2026-12-13',
      },
      {
        adapter_id: 'instagram_native',
        platform: 'Instagram Native App',
        display_name: 'Instagram Mobile App',
        version: '0.1.0',
        capabilities: [],
        status: 'unsupported',
        notes: 'Third-party native mobile feeds do not expose external ranking or filtering APIs.',
        policy_reviewed_at: '2026-12-13',
      },
      {
        adapter_id: 'tiktok_native',
        platform: 'TikTok Native App',
        display_name: 'TikTok Mobile App',
        version: '0.1.0',
        capabilities: [],
        status: 'unsupported',
        notes: 'Third-party native mobile feeds do not expose external ranking or filtering APIs.',
        policy_reviewed_at: '2026-12-13',
      },
      {
        adapter_id: 'facebook_native',
        platform: 'Facebook Native App',
        display_name: 'Facebook Mobile App',
        version: '0.1.0',
        capabilities: [],
        status: 'unsupported',
        notes: 'Third-party native mobile feeds do not expose external ranking or filtering APIs.',
        policy_reviewed_at: '2026-12-13',
      },
    ];
  }

  getAdapterStatusMap(userId: string): Record<string, AdapterStatus> {
    const map: Record<string, AdapterStatus> = {};
    for (const a of this.getPlatformAdapters(userId)) {
      map[a.adapter_id] = a.status;
    }
    return map;
  }

  getPlatformStatus(userId: string) {
    const { active_state } = this.getActivePreference(userId);
    return {
      preference_version: active_state.version,
      last_synced_at: active_state.activated_at,
      adapters: this.getPlatformAdapters(userId),
    };
  }

  /**
   * ALGO Discovery Feed (Hybrid Ranking + MMR Diversity + Explore/Exploit Bandits):
   * Fetches live YouTube videos by Genre x Language x Place, filters via the 7-rank engine,
   * and reranks with Hybrid multi-signal scoring, MMR channel/topic diversity, and UCB1 exploration.
   */
  async getDiscoveryFeed(userId: string, limit = 12, exploreRatio = 0.2) {
    const { active_profile } = this.getActivePreference(userId);
    const safeLimit = Math.max(4, Math.min(24, limit));
    const safeExplore = Number.isFinite(exploreRatio)
      ? Math.max(0, Math.min(0.5, exploreRatio))
      : 0.2;
    const weights =
      Object.keys(active_profile.weights).length > 0
        ? normalizeWeights(active_profile.weights)
        : normalizeWeights(
            Object.fromEntries(
              (active_profile.include_rules.categories.length
                ? active_profile.include_rules.categories
                : ['entertainment', 'education', 'music', 'lifestyle']
              ).map((c) => [c, 1]),
            ),
          );

    const slotAllocation = allocateWeightedSlots(weights, safeLimit);

    // Stage 1: Fetch live YouTube results tailored by Genre x Language x Place
    const live = await this.youtubeDiscovery.fetchLiveVideos(active_profile, safeLimit + 10);
    const candidates = live && live.entries.length > 0 ? live.entries : CURATED_YOUTUBE_CATALOG;
    const feedSource = live && live.entries.length > 0 ? live.source : ('curated_catalog' as const);

    // Evaluate all candidate items through the deterministic 7-rank engine
    const evaluated = candidates.map((entry) => {
      const classification = classifyMetadataDeterministic({
        title: entry.title,
        channel: entry.channel,
        tags: [entry.category, entry.subcategory],
        language: entry.language,
        geography: entry.geography,
      });
      if (!classification.topics.includes(entry.category)) {
        classification.topics.push(entry.category);
      }
      if (!classification.subtopics.includes(entry.subcategory)) {
        classification.subtopics.push(entry.subcategory);
      }
      const evaluation = evaluateContent(active_profile, classification);
      const item: DiscoveryItem = {
        ...entry,
        thumbnail_url: `https://i.ytimg.com/vi/${entry.video_id}/hqdefault.jpg`,
        embed_url: `https://www.youtube.com/embed/${entry.video_id}`,
        watch_url: `https://www.youtube.com/watch?v=${entry.video_id}`,
        source: feedSource,
        evaluation,
      };
      return item;
    });

    const allowed = evaluated.filter((item) => item.evaluation.decision !== 'filter');

    // Hybrid + MMR Diversity + Explore/Exploit Bandit Reranking
    if (!this.storage.db.banditStats) {
      this.storage.db.banditStats = {};
    }
    const userBandit = this.storage.db.banditStats[userId] || {};
    const totalInteractions = Object.values(userBandit).reduce(
      (sum, s) => sum + s.impressions + s.positive + s.negative,
      0,
    );

    const ranked = rankDiscoveryFeed(allowed, active_profile, {
      exploreRatio: safeExplore,
      limit: safeLimit,
      creatorBanditStats: userBandit,
      totalInteractions,
    });

    // Record lightweight impressions so UCB1 exploration naturally rotates fresh creators
    const now = new Date().toISOString();
    if (!this.storage.db.banditStats[userId]) {
      this.storage.db.banditStats[userId] = {};
    }
    for (const item of ranked) {
      const key = item.channel.trim().toLowerCase();
      if (!key) continue;
      const cur = this.storage.db.banditStats[userId][key] || {
        impressions: 0,
        positive: 0,
        negative: 0,
        last_interacted_at: now,
      };
      cur.impressions += 1;
      this.storage.db.banditStats[userId][key] = cur;
    }

    return {
      profile_name: active_profile.name,
      query_used: live?.query,
      ranking_engine: 'hybrid_mmr_bandit',
      explore_ratio: safeExplore,
      weights_used: weights,
      slot_allocation: slotAllocation,
      source: feedSource,
      filtered_out_count: evaluated.length - allowed.length,
      items: ranked,
    };
  }

  async classifyContent(userId: string, raw: unknown) {
    const t0 = performance.now();
    const parsed = classifyRequestSchema.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const classification = await this.aiClassifier.classify({
      title: parsed.data.title,
      channel: parsed.data.channel,
      tags: parsed.data.tags,
      language: parsed.data.language,
      geography: parsed.data.geography,
    });

    let evaluation = null;
    if (parsed.data.evaluate_against_active) {
      const { active_profile } = this.getActivePreference(userId);
      evaluation = evaluateContent(active_profile, classification);
    }

    return {
      classification,
      evaluation,
      classifier_source: classification.classifier_source,
      latency_ms: Number((performance.now() - t0).toFixed(2)),
    };
  }

  submitFeedback(userId: string, raw: unknown) {
    const parsed = feedbackSchema.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const fb = {
      feedback_id: `fb_${crypto.randomUUID().slice(0, 8)}`,
      user_id: userId,
      content_key: parsed.data.content_key,
      title: parsed.data.title,
      reported_labels: parsed.data.reported_labels,
      action: parsed.data.action,
      notes: parsed.data.notes,
      created_at: new Date().toISOString(),
    };
    this.storage.db.feedback.push(fb);

    // Update creator bandit stats from every watch, +More, or Never Show signal
    if (parsed.data.creator) {
      const creatorKey = parsed.data.creator.trim().toLowerCase();
      if (creatorKey) {
        if (!this.storage.db.banditStats) this.storage.db.banditStats = {};
        if (!this.storage.db.banditStats[userId]) this.storage.db.banditStats[userId] = {};
        const stat = this.storage.db.banditStats[userId][creatorKey] || {
          impressions: 0,
          positive: 0,
          negative: 0,
          last_interacted_at: fb.created_at,
        };
        if (parsed.data.action === 'watched') stat.positive += 1;
        if (parsed.data.action === 'allow_similar') stat.positive += 3;
        if (parsed.data.action === 'hide_similar') stat.negative += 3;
        if (parsed.data.action === 'misclassified') stat.negative += 1;
        stat.last_interacted_at = fb.created_at;
        this.storage.db.banditStats[userId][creatorKey] = stat;
      }
    }

    // Stage 2: 1-click taste learning directly updates the active profile
    let profileUpdated = false;
    const active = this.storage.db.activePreferences[userId];
    const profile = active ? this.storage.db.profiles[active.profile_id] : undefined;
    if (profile && parsed.data.creator) {
      const creator = parsed.data.creator.trim();
      if (parsed.data.action === 'allow_similar' && !profile.include_rules.creators.includes(creator)) {
        profile.include_rules.creators.push(creator);
        profile.exclude_rules.creators = profile.exclude_rules.creators.filter(
          (c) => c.toLowerCase() !== creator.toLowerCase(),
        );
        profileUpdated = true;
      } else if (
        parsed.data.action === 'hide_similar' &&
        !profile.exclude_rules.creators.includes(creator)
      ) {
        profile.exclude_rules.creators.push(creator);
        profile.include_rules.creators = profile.include_rules.creators.filter(
          (c) => c.toLowerCase() !== creator.toLowerCase(),
        );
        profileUpdated = true;
      }
      if (profileUpdated && active) {
        profile.updated_at = new Date().toISOString();
        active.version += 1;
        this.emitUpdate(userId);
      }
    }

    this.storage.persist();
    return { saved: true, feedback_id: fb.feedback_id, profile_updated: profileUpdated };
  }

  exportAccount(userId: string) {
    const user = this.storage.db.users[userId];
    if (!user) throw new NotFoundException('User not found');
    return {
      exported_at: new Date().toISOString(),
      user: this.toPublicUser(user),
      profiles: this.listProfiles(userId),
      active_preference: this.storage.db.activePreferences[userId] ?? null,
      activation_events: this.storage.db.activationEvents.filter((e) => e.user_id === userId),
      feedback: this.storage.db.feedback.filter((f) => f.user_id === userId),
    };
  }

  deleteAccount(userId: string) {
    const user = this.storage.db.users[userId];
    if (!user) throw new NotFoundException('User not found');
    delete this.storage.db.users[userId];
    for (const p of this.listProfiles(userId)) {
      delete this.storage.db.profiles[p.profile_id];
    }
    delete this.storage.db.activePreferences[userId];
    this.storage.db.activationEvents = this.storage.db.activationEvents.filter(
      (e) => e.user_id !== userId,
    );
    this.storage.db.feedback = this.storage.db.feedback.filter((f) => f.user_id !== userId);
    this.storage.persist();
    return { deleted: true };
  }

  private emitUpdate(userId: string): void {
    const state = this.storage.db.activePreferences[userId];
    if (!state) return;
    const profile = this.storage.db.profiles[state.profile_id];
    if (!profile) return;
    this.stream$.next({
      user_id: userId,
      active_state: state,
      active_profile: profile,
      adapters: this.getAdapterStatusMap(userId),
    });
  }
}
