import { Injectable } from '@nestjs/common';
import type { ContentClassification } from '@algo/shared';
import { CATEGORIES, classifyMetadataDeterministic } from '@algo/taxonomy';

const ALLOWED_TOPICS = new Set<string>(
  CATEGORIES.filter((c) => c.parent_id === null).map((c) => c.slug),
);
const ALLOWED_SUBTOPICS = new Set<string>(
  CATEGORIES.filter((c) => c.parent_id !== null).map((c) => c.slug),
);

interface LanguageDetector {
  language: string;
  scriptRegex?: RegExp;
  romanizedKeywords: string[];
  defaultPlace?: string;
}

const MULTILINGUAL_DETECTORS: LanguageDetector[] = [
  {
    language: 'Telugu',
    scriptRegex: /[\u0C00-\u0C7F]/,
    romanizedKeywords: ['telugu', 'tollywood', 'hyderabad', 'jabardasth', 'etv', 'maa tv', 'pelli', 'bava'],
    defaultPlace: 'Hyderabad',
  },
  {
    language: 'Hindi',
    scriptRegex: /[\u0900-\u097F]/,
    romanizedKeywords: ['hindi', 'bollywood', 'mumbai', 'kapil sharma', 'tvf', 'taarak mehta', 'desi'],
    defaultPlace: 'Mumbai',
  },
  {
    language: 'Tamil',
    scriptRegex: /[\u0B80-\u0BFF]/,
    romanizedKeywords: ['tamil', 'kollywood', 'chennai', 'vadivelu', 'vijay tv', 'mokkapostu'],
    defaultPlace: 'Chennai',
  },
  {
    language: 'Malayalam',
    scriptRegex: /[\u0D00-\u0D7F]/,
    romanizedKeywords: ['malayalam', 'mollywood', 'kerala', 'kochi', 'karikku'],
    defaultPlace: 'India',
  },
  {
    language: 'Kannada',
    scriptRegex: /[\u0C80-\u0CFF]/,
    romanizedKeywords: ['kannada', 'sandalwood', 'bengaluru', 'bangalore'],
    defaultPlace: 'Bengaluru',
  },
  {
    language: 'Korean',
    scriptRegex: /[\uAC00-\uD7AF]/,
    romanizedKeywords: ['korean', 'kdrama', 'k-drama', 'seoul', 'kpop'],
    defaultPlace: 'South Korea',
  },
  {
    language: 'Japanese',
    scriptRegex: /[\u3040-\u30FF\u4E00-\u9FAF]/,
    romanizedKeywords: ['japanese', 'tokyo', 'anime', 'jdrama'],
    defaultPlace: 'Japan',
  },
  {
    language: 'Spanish',
    romanizedKeywords: ['espanol', 'español', 'comedia', 'novela', 'mexico', 'latino'],
  },
];

@Injectable()
export class AiClassifierService {
  private readonly cache = new Map<string, ContentClassification>();

  detectLanguageAndPlace(text: string): { language?: string; geography?: string } {
    const lower = text.toLowerCase();
    for (const d of MULTILINGUAL_DETECTORS) {
      if (d.scriptRegex && d.scriptRegex.test(text)) {
        return { language: d.language, geography: d.defaultPlace };
      }
      if (d.romanizedKeywords.some((kw) => lower.includes(kw))) {
        return { language: d.language, geography: d.defaultPlace };
      }
    }
    return {};
  }

  async classify(input: {
    title: string;
    channel?: string;
    tags?: string[];
    language?: string;
    geography?: string;
    useAiFallback?: boolean;
  }): Promise<ContentClassification & { classifier_source: string }> {
    const combinedText = `${input.title} ${input.channel || ''} ${(input.tags || []).join(' ')}`;
    const detected = this.detectLanguageAndPlace(combinedText);

    const deterministic = classifyMetadataDeterministic({
      title: input.title,
      channel: input.channel,
      tags: input.tags,
      language: input.language || detected.language,
      geography: input.geography || detected.geography,
    });

    const topConf = deterministic.confidence ?? 0;
    const externalLlmEnabled = process.env.ENABLE_EXTERNAL_LLM_CLASSIFIER === 'true';
    const needsFallback =
      externalLlmEnabled &&
      input.useAiFallback !== false &&
      process.env.ALGO_TEST_MODE !== '1' &&
      (deterministic.topics.length === 0 || topConf < 0.75);

    if (!needsFallback) {
      return { ...deterministic, classifier_source: 'deterministic_multilingual' };
    }

    const cacheKey = `${input.title}::${input.channel || ''}`.toLowerCase();
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return { ...cached, classifier_source: 'ai_cached' };
    }

    const aiResult = await this.callLlmClassifier(input.title, input.channel, deterministic);
    if (aiResult) {
      this.cache.set(cacheKey, aiResult);
      return { ...aiResult, classifier_source: 'llm_fallback' };
    }

    return { ...deterministic, classifier_source: 'deterministic_multilingual' };
  }

  private async callLlmClassifier(
    title: string,
    channel: string | undefined,
    base: ContentClassification,
  ): Promise<ContentClassification | null> {
    const systemPrompt =
      'You are ALGO content classifier. Classify YouTube video metadata into JSON only: ' +
      '{"topics": string[], "subtopics": string[], "language": string, "geography": string, "confidence": number}. ' +
      'Use topics from: entertainment, politics, news, education, motivation, spiritual, emotional, lifestyle, gaming, creative, sports, music, business_finance. ' +
      'Use subtopics from: comedy, drama, romcoms, sitcoms, political_satire, political_news, celebrity, coding, science, travel, instrumental, startups.';

    const userPrompt = `Title: ${title}\nChannel: ${channel || 'Unknown'}`;

    try {
      // Option 1: Azure OpenAI
      const azureKey = process.env.AZURE_OPENAI_API_KEY;
      const azureEndpoint = process.env.AZURE_OPENAI_ENDPOINT;
      if (azureKey && azureEndpoint) {
        const deployment = process.env.AZURE_OPENAI_DEPLOYMENT || process.env.VIBESECUR_WORKER_MODEL || 'gpt-4o-mini';
        const baseUrl = azureEndpoint.replace(/\/+$/, '');
        const url = baseUrl.includes('/chat/completions')
          ? baseUrl
          : `${baseUrl}/openai/deployments/${deployment}/chat/completions?api-version=2024-08-01-preview`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'api-key': azureKey,
          },
          body: JSON.stringify({
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            temperature: 0,
            max_tokens: 180,
            response_format: { type: 'json_object' },
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const raw = data.choices?.[0]?.message?.content;
          if (raw) return this.mergeLlmJson(raw, base);
        }
      }

      // Option 2: Gemini API (API key passed via header, not URL query string)
      const geminiKey = process.env.GEMINI_API_KEY;
      if (geminiKey) {
        const res = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': geminiKey,
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0 },
            }),
            signal: AbortSignal.timeout(6000),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (raw) return this.mergeLlmJson(raw, base);
        }
      }

      // Option 3: OpenAI API
      const openaiKey = process.env.OPENAI_API_KEY;
      if (openaiKey) {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            temperature: 0,
            max_tokens: 180,
            response_format: { type: 'json_object' },
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const raw = data.choices?.[0]?.message?.content;
          if (raw) return this.mergeLlmJson(raw, base);
        }
      }
    } catch {
      return null;
    }

    return null;
  }

  mergeLlmJson(raw: string, base: ContentClassification): ContentClassification | null {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
      }
      const record = parsed as Record<string, unknown>;

      const rawTopics = Array.isArray(record.topics) ? record.topics : [];
      const rawSubtopics = Array.isArray(record.subtopics) ? record.subtopics : [];
      const validatedTopics = rawTopics
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().toLowerCase())
        .filter((t) => ALLOWED_TOPICS.has(t))
        .slice(0, 6);
      const validatedSubtopics = rawSubtopics
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => ALLOWED_SUBTOPICS.has(s))
        .slice(0, 8);

      const rawLang =
        typeof record.language === 'string' && record.language.trim().length > 0 && record.language.trim().length <= 40
          ? record.language.trim()
          : undefined;
      const rawGeo =
        typeof record.geography === 'string' && record.geography.trim().length > 0 && record.geography.trim().length <= 60
          ? record.geography.trim()
          : undefined;

      const rawConf =
        typeof record.confidence === 'number' && Number.isFinite(record.confidence)
          ? Math.min(1, Math.max(0, record.confidence))
          : 0.85;

      const topics = Array.from(new Set([...base.topics, ...validatedTopics]));
      const subtopics = Array.from(new Set([...base.subtopics, ...validatedSubtopics]));

      return {
        ...base,
        topics,
        subtopics,
        language: rawLang ? { value: rawLang, confidence: rawConf } : base.language,
        geography: rawGeo ? { value: rawGeo, confidence: rawConf } : base.geography,
        confidence: Math.max(base.confidence, rawConf),
        evidence: [...(base.evidence || []), 'llm_fallback'],
      };
    } catch {
      return null;
    }
  }
}
