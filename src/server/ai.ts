import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { WeeklyAnalysisOutputSchema, type WeeklyAnalysisOutput } from '../shared/types.ts';

let sharedAiClient: GoogleGenAI | null = null;

const DEFAULT_GEMINI_MODEL = 'gemini-helium';
const MAX_RETRY_ATTEMPTS = 2;

export class AiUpstreamError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'AiUpstreamError';
    this.statusCode = statusCode;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiUpstreamError('AI service is not configured on the server right now.', 503);
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAiClient;
}

function getHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as Record<string, unknown>;
  const direct = e.statusCode ?? e.status;
  if (typeof direct === 'number') return direct;
  const data = e['data$'];
  if (data && typeof data === 'object') {
    const meta = (data as Record<string, unknown>).httpMeta;
    if (meta && typeof meta === 'object') {
      const resp = (meta as Record<string, unknown>).response;
      if (resp && typeof resp === 'object' && typeof (resp as Record<string, unknown>).status === 'number') {
        return (resp as Record<string, unknown>).status as number;
      }
    }
  }
  return undefined;
}

function formatGeminiError(err: unknown): AiUpstreamError {
  if (err instanceof AiUpstreamError) return err;
  const status = getHttpStatus(err);
  const rawMessage = err instanceof Error ? err.message : String(err);

  if (status === 503 || /service_unavailable|high demand/i.test(rawMessage)) {
    return new AiUpstreamError(
      'The AI service is temporarily busy. Please try again in a few moments.',
      503,
    );
  }
  if (status === 429 || /resource_exhausted|quota|rate limit/i.test(rawMessage)) {
    return new AiUpstreamError(
      'AI usage limit reached right now. Please wait a moment and try again.',
      429,
    );
  }
  if (status === 401 || status === 403 || /api_key_invalid|permission_denied/i.test(rawMessage)) {
    return new AiUpstreamError(
      'AI service access is unavailable. Please check the server API key in Settings > Secrets.',
      status ?? 403,
    );
  }
  return new AiUpstreamError(
    rawMessage && rawMessage.length < 300
      ? rawMessage
      : 'Unable to reach the AI service right now. Please try again.',
    status && status >= 400 && status < 600 ? status : 502,
  );
}

function extractInteractionText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  const direct = interaction.output_text?.trim();
  if (direct) return direct;
  let combined = '';
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const part of step.content) {
        if (part.type === 'text' && typeof part.text === 'string') {
          combined += part.text;
        }
      }
    }
  }
  return combined.trim();
}

async function runGeminiWithRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = getHttpStatus(err);
      const isRetryable = status === 503 || status === 429 || status === 500 || status === 502 || status === 504;
      if (!isRetryable || attempt === MAX_RETRY_ATTEMPTS) {
        break;
      }
      const delayMs = 600 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw formatGeminiError(lastErr);
}

export const AnalyzeReviewRequestSchema = z.object({
  aiTone: z.enum(['direct', 'encouraging', 'analytical']).optional().default('analytical'),
  currentReview: z.object({
    weekStart: z.string(),
    weekEnd: z.string(),
    wentWell: z.string().max(8000),
    achievements: z.array(z.string().max(300)).max(20),
    achievementTags: z.array(z.string().max(60)).max(12),
    slipped: z.string().max(8000),
    unfinishedTasks: z.array(z.string().max(300)).max(20),
    obstacles: z.array(z.string().max(200)).max(15),
    distractions: z.array(z.string().max(200)).max(15),
    improvementNotes: z.string().max(4000).optional().default(''),
    weeklyRating: z.number().min(1).max(10),
    mood: z.string(),
    energyLevel: z.number().min(1).max(10),
    biggestAchievement: z.string().max(1000).optional().default(''),
    biggestLesson: z.string().max(1000).optional().default(''),
    oneThingToImprove: z.string().max(1000).optional().default(''),
  }),
  weekGoals: z
    .array(
      z.object({
        title: z.string(),
        priority: z.string(),
        status: z.string(),
        progress: z.number(),
        measurableTarget: z.string().optional().default(''),
      }),
    )
    .max(30),
  nextWeekGoals: z
    .array(
      z.object({
        title: z.string(),
        priority: z.string(),
        measurableTarget: z.string().optional().default(''),
      }),
    )
    .max(20),
  habitSummary: z
    .array(
      z.object({
        name: z.string(),
        completedDays: z.number(),
        targetDaysPerWeek: z.number(),
      }),
    )
    .max(30),
  previousReviews: z
    .array(
      z.object({
        weekStart: z.string(),
        weeklyRating: z.number(),
        wentWell: z.string().max(1200),
        slipped: z.string().max(1200),
        obstacles: z.array(z.string()).max(10),
      }),
    )
    .max(6)
    .optional()
    .default([]),
});

export type AnalyzeReviewRequest = z.infer<typeof AnalyzeReviewRequestSchema>;

const ANALYSIS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    weekly_summary: { type: 'string' },
    achievements: { type: 'array', items: { type: 'string' } },
    improvement_areas: { type: 'array', items: { type: 'string' } },
    recurring_obstacles: { type: 'array', items: { type: 'string' } },
    productivity_observations: { type: 'string' },
    goal_analysis: { type: 'string' },
    habit_observations: { type: 'string' },
    unfinished_goal_reasons: { type: 'string' },
    recommendations: { type: 'array', items: { type: 'string' } },
    next_week_strategy: { type: 'string' },
    motivational_message: { type: 'string' },
  },
  required: [
    'weekly_summary',
    'achievements',
    'improvement_areas',
    'recurring_obstacles',
    'productivity_observations',
    'goal_analysis',
    'habit_observations',
    'unfinished_goal_reasons',
    'recommendations',
    'next_week_strategy',
    'motivational_message',
  ],
};

async function callOpenAiCompatibleProvider(
  systemInstruction: string,
  userPrompt: string,
  jsonMode: boolean,
): Promise<{ text: string; modelUsed: string }> {
  const providerUrl = process.env.AI_PROVIDER_URL!;
  const providerKey = process.env.AI_PROVIDER_API_KEY;
  const model = process.env.AI_MODEL || 'gpt-4o-mini';

  if (!providerKey) {
    throw new Error('AI_PROVIDER_API_KEY must be set when AI_PROVIDER_URL is configured.');
  }

  const endpoint = providerUrl.endsWith('/chat/completions')
    ? providerUrl
    : `${providerUrl.replace(/\/$/, '')}/chat/completions`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${providerKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Configured AI provider error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('AI provider returned empty content.');
  }
  return { text, modelUsed: model };
}

export async function generateWeeklyAnalysis(
  payload: AnalyzeReviewRequest,
): Promise<{ analysis: WeeklyAnalysisOutput; modelUsed: string }> {
  const { currentReview, weekGoals, nextWeekGoals, habitSummary, previousReviews, aiTone } = payload;

  const hasContent =
    currentReview.wentWell.trim().length > 0 ||
    currentReview.slipped.trim().length > 0 ||
    currentReview.achievements.length > 0 ||
    currentReview.unfinishedTasks.length > 0 ||
    weekGoals.length > 0 ||
    nextWeekGoals.length > 0;

  if (!hasContent) {
    throw new Error('Please add reflection notes, achievements, or goals before generating an AI analysis.');
  }

  const toneInstruction =
    aiTone === 'direct'
      ? 'Be concise, candid, and pragmatic. Focus on leverage and root causes.'
      : aiTone === 'encouraging'
        ? 'Be supportive, warm, and constructive while staying strictly grounded in facts.'
        : 'Be analytical, structured, and pattern-focused.';

  const systemInstruction = `You are a Personal Growth Analyst for a Weekly Review system. ${toneInstruction}

CRITICAL GROUNDING RULES:
1. Only cite events, tasks, habits, goals, ratings, and obstacles explicitly provided in the user's JSON data below.
2. NEVER fabricate achievements, metrics, or events that are not in the provided records.
3. Explicitly distinguish user-reported facts from your AI-generated suggestions or hypotheses (use phrasing like "Based on your note..." or "Suggested hypothesis:").
4. Give exactly 3 realistic, specific, actionable recommendations tied to why they matter based on this week and prior weeks.
5. Do NOT output generic motivational fluff. Keep every observation grounded in the user's real history.
6. Return valid JSON matching the exact schema.`;

  const userPrompt = `Analyze this user's weekly review and historical context and produce the structured JSON analysis.

USER DATA:
${JSON.stringify(
  {
    currentReview,
    goalsFromReviewedWeek: weekGoals,
    goalsPlannedForNextWeek: nextWeekGoals,
    habitConsistencyThisWeek: habitSummary,
    priorWeeksHistory: previousReviews,
  },
  null,
  2,
)}`;

  let rawText = '';
  let modelUsed = DEFAULT_GEMINI_MODEL;

  if (process.env.AI_PROVIDER_URL) {
    const res = await callOpenAiCompatibleProvider(systemInstruction, userPrompt, true);
    rawText = res.text;
    modelUsed = res.modelUsed;
  } else {
    const ai = getGeminiClient();
    const interaction = await runGeminiWithRetry(() =>
      ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: userPrompt,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYSIS_JSON_SCHEMA,
        },
      }),
    );
    rawText = extractInteractionText(interaction);
  }

  if (!rawText) {
    throw new Error('AI service returned an empty analysis response.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    parsed = JSON.parse(cleaned);
  }

  const validated = WeeklyAnalysisOutputSchema.parse(parsed);
  return { analysis: validated, modelUsed };
}

const NullableString = (maxLen: number, fallback = '') =>
  z
    .string()
    .nullish()
    .transform((v) => (typeof v === 'string' ? v.slice(0, maxLen) : fallback));

const NullableNumber = (fallback = 0) =>
  z
    .number()
    .finite()
    .nullish()
    .transform((v) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback));

export const CoachAskRequestSchema = z.object({
  question: z.string().trim().min(1, 'Please type a question first.').max(2000),
  aiTone: z.enum(['direct', 'encouraging', 'analytical']).nullish().transform((v) => v ?? 'analytical'),
  conversationHistory: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().transform((v) => v.slice(0, 4000)),
      }),
    )
    .nullish()
    .transform((v) => (Array.isArray(v) ? v.slice(-12) : [])),
  userContext: z
    .object({
      reviews: z
        .array(
          z.object({
            weekStart: NullableString(20),
            weekEnd: NullableString(20),
            status: NullableString(40, 'draft'),
            weeklyRating: NullableNumber(7),
            energyLevel: NullableNumber(7),
            mood: NullableString(40, 'neutral'),
            productivityScore: NullableNumber(0),
            wentWell: NullableString(1500),
            slipped: NullableString(1500),
            obstacles: z
              .array(z.string().transform((s) => s.slice(0, 200)))
              .nullish()
              .transform((v) => (Array.isArray(v) ? v.slice(0, 15) : [])),
            biggestLesson: NullableString(500),
          }),
        )
        .nullish()
        .transform((v) => (Array.isArray(v) ? v.slice(0, 16) : [])),
      goals: z
        .array(
          z.object({
            weekStart: NullableString(20),
            title: NullableString(200),
            priority: NullableString(20, 'medium'),
            status: NullableString(40, 'pending'),
            progress: NullableNumber(0),
            category: NullableString(60, 'General'),
          }),
        )
        .nullish()
        .transform((v) => (Array.isArray(v) ? v.slice(0, 50) : [])),
      habits: z
        .array(
          z.object({
            name: NullableString(120),
            category: NullableString(60, 'Daily'),
            targetDaysPerWeek: NullableNumber(5),
            recentCompletions: NullableNumber(0),
          }),
        )
        .nullish()
        .transform((v) => (Array.isArray(v) ? v.slice(0, 30) : [])),
    })
    .nullish()
    .transform((v) => v ?? { reviews: [], goals: [], habits: [] }),
});

export type CoachAskRequest = z.infer<typeof CoachAskRequestSchema>;

export async function askAiPersonalCoach(
  payload: CoachAskRequest,
): Promise<{ reply: string; modelUsed: string }> {
  const { question, aiTone, conversationHistory, userContext } = payload;

  const toneInstruction =
    aiTone === 'direct'
      ? 'Be direct, incisive, and practical.'
      : aiTone === 'encouraging'
        ? 'Be supportive and clear-eyed.'
        : 'Be analytical, evidence-based, and structured.';

  const systemInstruction = `You are the user's AI Personal Growth Coach. ${toneInstruction}

STRICT DATA INTEGRITY RULES:
1. Base every claim, comparison, and pattern strictly on the user's saved weekly reviews, goals, and habits provided below.
2. NEVER invent past weeks, scores, or goals. If there is insufficient data (e.g., fewer than 2 weeks for a month-over-month comparison), explicitly say so and work with what exists.
3. Cite exact week dates, goal titles, habit names, and ratings from the context when explaining patterns.
4. Keep responses concise, easy to read with short headings or bullet points, and directly actionable.`;

  const contextBlock = `AUTHORIZED USER HISTORY:
${JSON.stringify(userContext, null, 2)}

RECENT CONVERSATION:
${conversationHistory.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n')}

USER QUESTION:
${question}`;

  if (process.env.AI_PROVIDER_URL) {
    const res = await callOpenAiCompatibleProvider(systemInstruction, contextBlock, false);
    return { reply: res.text, modelUsed: res.modelUsed };
  }

  const ai = getGeminiClient();
  const interaction = await runGeminiWithRetry(() =>
    ai.interactions.create({
      model: DEFAULT_GEMINI_MODEL,
      input: contextBlock,
      system_instruction: systemInstruction,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
    }),
  );

  const reply = extractInteractionText(interaction);
  if (!reply) {
    throw new AiUpstreamError('AI coach returned an empty response.', 502);
  }

  return { reply, modelUsed: DEFAULT_GEMINI_MODEL };
}
