import { z } from 'zod';

export const ruleSetSchema = z.object({
  categories: z.array(z.string().trim().min(1)).default([]),
  subcategories: z.array(z.string().trim().min(1)).default([]),
  keywords: z.array(z.string().trim().min(1)).default([]),
  creators: z.array(z.string().trim().min(1)).default([]),
});

export const createProfileSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).optional(),
  include_rules: ruleSetSchema.default({ categories: [], subcategories: [], keywords: [], creators: [] }),
  exclude_rules: ruleSetSchema.default({ categories: [], subcategories: [], keywords: [], creators: [] }),
  weights: z.record(z.string(), z.number().min(0).max(100)).default({}),
  languages: z.array(z.string().trim().min(2).max(12)).default(['en']),
  geography: z.array(z.string().trim().min(2).max(60)).default([]),
  default_duration_min: z.number().int().min(1).max(1440).nullable().optional(),
  child_safe_age: z.enum(['off', 'kids_4_7', 'kids_8_12', 'teen_13_16']).optional(),
  block_ai_content: z.boolean().optional(),
  ranking_mode: z.enum(['focused', 'balanced', 'diverse']).optional(),
});

export const updateProfileSchema = createProfileSchema.partial();

export const activatePreferenceSchema = z.object({
  profile_id: z.string().trim().min(1),
  duration_minutes: z.number().int().min(1).max(1440).nullable().optional(),
  source: z.enum(['web', 'extension', 'voice', 'whatsapp', 'mobile']).default('web'),
  idempotency_key: z.string().trim().min(1).max(128),
});

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  display_name: z.string().trim().min(1).max(80),
  preferred_language: z.string().trim().min(2).max(12).default('en'),
  timezone: z.string().trim().min(2).max(60).default('UTC'),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const classifyRequestSchema = z.object({
  title: z.string().trim().min(1).max(300),
  channel: z.string().trim().max(120).optional(),
  tags: z.array(z.string().trim().max(60)).max(30).optional(),
  language: z.string().trim().max(12).optional(),
  geography: z.string().trim().max(60).optional(),
  evaluate_against_active: z.boolean().default(true),
});

export const feedbackSchema = z.object({
  content_key: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(300),
  creator: z.string().trim().max(120).optional(),
  reported_labels: z.array(z.string().trim().min(1)).default([]),
  action: z.enum(['misclassified', 'hide_similar', 'allow_similar', 'watched']),
  notes: z.string().trim().max(300).optional(),
});
