export type AdapterStatus =
  | 'not_connected'
  | 'connected'
  | 'preference_synced'
  | 'filtering_supported'
  | 'filtering_active'
  | 'partially_supported'
  | 'unsupported'
  | 'error';

export type ActivationSource =
  | 'web'
  | 'extension'
  | 'voice'
  | 'whatsapp'
  | 'mobile'
  | 'system_restore';

export type Decision = 'allow' | 'filter' | 'prioritise' | 'uncertain' | 'unsupported';

export type ContentFormat =
  | 'short_video'
  | 'long_video'
  | 'live_stream'
  | 'article'
  | 'image'
  | 'unknown';

export interface User {
  user_id: string;
  email: string;
  display_name: string;
  preferred_language: string;
  timezone: string;
  status: 'active' | 'deleted';
  created_at: string;
}

export interface CategoryDefinition {
  category_id: string;
  parent_id: string | null;
  slug: string;
  display_name: string;
  aliases: string[];
  keywords: string[];
  taxonomy_version: string;
}

export interface RuleSet {
  categories: string[];
  subcategories: string[];
  keywords: string[];
  creators: string[];
}

export type ChildSafeAgeTier = 'off' | 'kids_4_7' | 'kids_8_12' | 'teen_13_16';

export type RankingMode = 'focused' | 'balanced' | 'diverse';

export interface PreferenceProfile {
  profile_id: string;
  user_id: string;
  name: string;
  description?: string;
  is_template?: boolean;
  include_rules: RuleSet;
  exclude_rules: RuleSet;
  weights: Record<string, number>;
  languages: string[];
  geography: string[];
  default_duration_min: number | null;
  child_safe_age?: ChildSafeAgeTier;
  block_ai_content?: boolean;
  ranking_mode?: RankingMode;
  created_at: string;
  updated_at: string;
}

export interface ActivePreference {
  user_id: string;
  profile_id: string;
  previous_profile_id: string | null;
  source: ActivationSource;
  activated_at: string;
  expires_at: string | null;
  version: number;
}

export interface PlatformAdapterInfo {
  adapter_id: string;
  platform: string;
  display_name: string;
  version: string;
  capabilities: string[];
  status: AdapterStatus;
  notes: string;
  policy_reviewed_at: string;
}

export interface ConfidenceField {
  value: string;
  confidence: number;
}

export interface ContentClassification {
  content_key?: string;
  title?: string;
  creator?: string;
  topics: string[];
  subtopics: string[];
  format: ContentFormat;
  language: ConfidenceField;
  geography?: ConfidenceField;
  tone: string[];
  confidence: number;
  label_confidences?: Record<string, number>;
  evidence?: string[];
}

export interface MatchedRule {
  rank: number;
  rule_type:
    | 'creator_allow'
    | 'creator_exclude'
    | 'child_safe_filter'
    | 'ai_content_filter'
    | 'keyword_exclude'
    | 'subcategory_allow'
    | 'subcategory_exclude'
    | 'category_exclude'
    | 'include_match'
    | 'uncertain_confidence'
    | 'default_allow';
  matched_value: string;
  explanation: string;
}

export interface EvaluationResult {
  decision: Decision;
  matched_rule: MatchedRule;
  score: number;
  confidence: number;
  missing_data: string[];
  recommended_action: 'show' | 'hide' | 'dim' | 'highlight' | 'none';
}

export interface RankingBreakdown {
  final_score: number;
  intent_score: number;
  affinity_score: number;
  freshness_score: number;
  exploration_bonus: number;
  diversity_penalty: number;
  bucket: 'exploit' | 'explore';
  reasons: string[];
}

export interface BanditStat {
  impressions: number;
  positive: number;
  negative: number;
  last_interacted_at: string;
}

export interface DiscoveryItem {
  video_id: string;
  title: string;
  channel: string;
  category: string;
  subcategory: string;
  language: string;
  geography: string;
  duration: string;
  thumbnail_url: string;
  embed_url: string;
  watch_url: string;
  published_at: string;
  source: 'youtube_api' | 'youtube_live' | 'curated_catalog';
  evaluation: EvaluationResult;
  ranking?: RankingBreakdown;
}

export interface ActivationResponse {
  success: boolean;
  active_profile: PreferenceProfile;
  active_state: ActivePreference;
  preference_version: number;
  status: 'preference_saved';
  adapters: Record<string, AdapterStatus>;
}

export interface ActivationEvent {
  event_id: string;
  user_id: string;
  source: ActivationSource;
  requested_profile_id: string;
  result: string;
  idempotency_key: string;
  created_at: string;
}

export interface ClassificationFeedback {
  feedback_id: string;
  user_id: string;
  content_key: string;
  title: string;
  reported_labels: string[];
  action: 'misclassified' | 'hide_similar' | 'allow_similar' | 'watched';
  notes?: string;
  created_at: string;
}
