// All Groq calls live here. The API key never leaves the server.
// Every function validates with zod, retries once, then falls back to a mock response.
import Groq from 'groq-sdk';
import { z, type ZodType } from 'zod';
import { WEEKDAYS, type AiMode, type DayMenu, type WeekMenu } from '../shared/types.js';

export const DEFAULT_VISION_MODEL = 'qwen/qwen3.8-27b';
export const DEFAULT_TEXT_MODEL = 'openai/gpt-oss-20b';

export function aiConfig(): { mode: AiMode; visionModel: string; textModel: string } {
  const key = process.env.GROQ_API_KEY?.trim() ?? '';
  return {
    mode: key ? 'groq' : 'mock',
    visionModel: process.env.GROQ_VISION_MODEL?.trim() || DEFAULT_VISION_MODEL,
    textModel: process.env.GROQ_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL,
  };
}

export interface AiResult<T> {
  data: T;
  source: AiMode;
}

let client: Groq | null = null;
function getClient(): Groq | null {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return null;
  if (!client) client = new Groq({ apiKey: key, timeout: 45_000, maxRetries: 1 });
  return client;
}

// ───────────── schemas ─────────────
const cleanDish = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, 40);
const toDishArray = (v: unknown): unknown => {
  if (v == null) return [];
  if (typeof v === 'string') return v.split(/[,;\n/|]+/);
  return v;
};
const dishList = z.preprocess(
  toDishArray,
  z
    .array(z.string())
    .transform((a) => a.map(cleanDish).filter((s) => s.length > 0).slice(0, 10)),
);
const dayMenuSchema = z.object({ breakfast: dishList, lunch: dishList, dinner: dishList });
export const weekSchema = z.object({
  monday: dayMenuSchema,
  tuesday: dayMenuSchema,
  wednesday: dayMenuSchema,
  thursday: dayMenuSchema,
  friday: dayMenuSchema,
  saturday: dayMenuSchema,
  sunday: dayMenuSchema,
});
const todaySchema = z.object({
  meal: z.preprocess((v) => (typeof v === 'string' ? v.toLowerCase().trim() : v), z.enum(['lunch', 'dinner'])),
  dishes: dishList.refine((a) => a.length > 0, 'no dishes found'),
});
const nudgeSchema = z.object({ nudge: z.string().min(5) });
const explainSchema = z.object({ reason: z.string().min(5) });

export type TodaysMeal = z.infer<typeof todaySchema>;

// ───────────── helpers ─────────────
function extractJson(text: string): unknown {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('no JSON object in model output');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function normalizeWeek(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  let obj = raw as Record<string, unknown>;
  const lower: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) lower[k.toLowerCase().trim()] = v;
  obj = lower;
  if (!('monday' in obj)) {
    const inner = Object.values(obj).find((v) => v && typeof v === 'object' && 'monday' in (v as object));
    if (inner) {
      const l2: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(inner as Record<string, unknown>)) l2[k.toLowerCase().trim()] = v;
      obj = l2;
    }
  }
  const out: Record<string, unknown> = {};
  for (const d of WEEKDAYS) {
    const day = obj[d] ?? obj[d.slice(0, 3)];
    if (day && typeof day === 'object') {
      const dm: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(day as Record<string, unknown>)) dm[k.toLowerCase().trim()] = v;
      out[d] = dm;
    } else {
      out[d] = {};
    }
  }
  return out;
}

type Content = string | Groq.Chat.Completions.ChatCompletionContentPart[];

async function callJson<T>(
  schema: ZodType<T>,
  opts: { model: string; system: string; user: Content; maxTokens: number; pre?: (raw: unknown) => unknown; label: string },
): Promise<T> {
  const groq = getClient();
  if (!groq) throw new Error('no Groq client (mock mode)');
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const full = attempt === 0;
      const effort = /gpt-oss/i.test(opts.model) ? 'low' : /qwen/i.test(opts.model) ? 'none' : null;
      const res = await groq.chat.completions.create({
        model: opts.model,
        temperature: 0,
        max_completion_tokens: opts.maxTokens,
        messages: [
          { role: 'system', content: opts.system },
          { role: 'user', content: opts.user },
        ],
        ...(full ? { response_format: { type: 'json_object' as const } } : {}),
        ...(full && effort ? { reasoning_effort: effort } : {}),
      });
      const text = res.choices[0]?.message?.content ?? '';
      let raw = extractJson(text);
      if (opts.pre) raw = opts.pre(raw);
      return schema.parse(raw);
    } catch (err) {
      lastErr = err;
      console.warn(`[ai] ${opts.label} attempt ${attempt + 1} failed:`, err instanceof Error ? err.message : err);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('AI call failed');
}

const stripDataUrl = (b64: string): string => b64.replace(/^data:image\/[a-z+.-]+;base64,/i, '');
const imagePart = (b64: string): Groq.Chat.Completions.ChatCompletionContentPart => ({
  type: 'image_url',
  image_url: { url: `data:image/jpeg;base64,${stripDataUrl(b64)}` },
});

// ───────────── mocks ─────────────
const MOCK_WEEK_DINNERS: string[][] = [
  ['Lauki', 'Dal Tadka', 'Jeera Rice', 'Roti'],
  ['Chole', 'Jeera Rice', 'Roti', 'Salad'],
  ['Aloo Gobhi', 'Dal Tadka', 'Rice', 'Roti'],
  ['Paneer Butter Masala', 'Rice', 'Naan', 'Gulab Jamun'],
  ['Lauki', 'Dal Tadka', 'Jeera Rice', 'Roti'],
  ['Veg Biryani', 'Raita', 'Roti', 'Kheer'],
  ['Kadhi Pakoda', 'Rice', 'Roti', 'Papad'],
];
const MOCK_BREAKFAST = ['Poha', 'Aloo Paratha', 'Upma', 'Idli Sambar', 'Bread Omelette', 'Poori Sabzi', 'Chole Kulche'];
const MOCK_LUNCH = ['Rajma', 'Mix Veg', 'Kadhi', 'Chole', 'Aloo Matar', 'Dal Fry', 'Paneer Masala'];

export function mockWeeklyMenu(): WeekMenu {
  const week = {} as WeekMenu;
  WEEKDAYS.forEach((d, i) => {
    const day: DayMenu = {
      breakfast: [MOCK_BREAKFAST[i], 'Tea'],
      lunch: [MOCK_LUNCH[i], 'Rice', 'Roti', 'Dal'],
      dinner: MOCK_WEEK_DINNERS[i],
    };
    week[d] = day;
  });
  return week;
}

export function mockTodaysMeal(): TodaysMeal {
  return { meal: 'dinner', dishes: ['Lauki', 'Dal', 'Rice', 'Roti'] };
}

export interface NudgeInput {
  hostel: string;
  dishes: string[];
  messScore: number | null;
  joined: number;
  cutoff: string;
}

function truncateNudge(text: string): string {
  let t = text
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
    .replace(/\s+/g, ' ')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();
  if (t.length <= 90) return t;
  const cut = t.slice(0, 90);
  const lastSpace = cut.lastIndexOf(' ');
  t = (lastSpace > 55 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\-–]+$/, '').trim();
  return t;
}

export function mockNudge(i: NudgeInput): string {
  const dish = i.dishes[0] ?? 'the main dish';
  if (i.joined < 3) return truncateNudge(`Tonight's mess has ${dish}. The MessBunk dinner slot is open until ${i.cutoff}.`);
  const variants = [
    `Mess Score is low tonight. ${i.joined} students have joined; order by ${i.cutoff}.`,
    `${i.joined} students have ordered MessBunk dinner. The fee drops as more join. Cutoff ${i.cutoff}.`,
    `Skip tonight's ${dish}: ${i.joined} hostel-mates already joined. Order by ${i.cutoff}.`,
  ];
  return truncateNudge(variants[(i.joined + dish.length) % variants.length]);
}

export interface ExplainInput {
  hostel: string;
  messScore: number;
  dishes: string[];
  history: { date: string; weekday: string; score: number; orders: number }[];
}

export function mockExplain(i: ExplainInput): string {
  const avg = i.history.length ? Math.round(i.history.reduce((s, h) => s + h.orders, 0) / i.history.length) : null;
  const dish = i.dishes[0] ?? 'The main sabzi';
  const mood = i.messScore < 3 ? 'low' : i.messScore < 3.8 ? 'middling' : 'strong';
  return avg !== null
    ? `${dish} night: expected score ${i.messScore.toFixed(1)} (${mood}); past ${i.history[0]?.weekday ?? 'same-day'} dinners like this drew ~${avg} orders.`
    : `${dish} night: expected score ${i.messScore.toFixed(1)} (${mood}), so demand follows the score trend.`;
}

// ───────────── public API ─────────────
const WEEKLY_SYSTEM =
  'You read photos of Indian college hostel mess weekly menu charts (English or Hinglish, possibly handwritten or a table). ' +
  'Reply with ONLY a JSON object, no commentary.';
const WEEKLY_PROMPT =
  'Extract the weekly mess menu from this image. Return JSON exactly shaped like ' +
  '{"monday":{"breakfast":["Poha","Tea"],"lunch":["Rajma","Rice"],"dinner":["Lauki","Dal","Rice","Roti"]},"tuesday":{...},"wednesday":{...},"thursday":{...},"friday":{...},"saturday":{...},"sunday":{...}}. ' +
  'All seven lowercase weekday keys and all three meals are required; use an empty array when a meal is not on the chart. ' +
  'Dish names in English, Title Case, no quantities, no timings, max 6 dishes per meal. ' +
  'Read the chart column by column: each day is one row, and breakfast, lunch and dinner are three SEPARATE cells. Never merge the dinner cell into lunch, and copy each cell exactly as written.';

export async function extractWeeklyMenu(imageBase64: string): Promise<AiResult<WeekMenu>> {
  if (getClient()) {
    try {
      const data = await callJson(weekSchema, {
        model: aiConfig().visionModel,
        system: WEEKLY_SYSTEM,
        user: [{ type: 'text', text: WEEKLY_PROMPT }, imagePart(imageBase64)],
        maxTokens: 2500,
        pre: normalizeWeek,
        label: 'extractWeeklyMenu',
      });
      const filled = WEEKDAYS.some((d) => data[d].dinner.length > 0);
      if (filled) return { data: data as WeekMenu, source: 'groq' };
      console.warn('[ai] extractWeeklyMenu returned an empty menu, using mock');
    } catch (err) {
      console.warn('[ai] extractWeeklyMenu falling back to mock:', err instanceof Error ? err.message : err);
    }
  }
  return { data: mockWeeklyMenu(), source: 'mock' };
}

export async function extractTodaysMeal(imageBase64: string): Promise<AiResult<TodaysMeal>> {
  if (getClient()) {
    try {
      const data = await callJson(todaySchema, {
        model: aiConfig().visionModel,
        system:
          'You read photos of a single hostel mess menu board or notice for today (English or Hinglish). Reply with ONLY a JSON object.',
        user: [
          {
            type: 'text',
            text:
              'Which meal is this and what dishes are being served? Return JSON like {"meal":"dinner","dishes":["Lauki","Dal","Rice","Roti"]}. ' +
              '"meal" must be "lunch" or "dinner" (pick the closest). Dishes in English Title Case, no quantities, max 8.',
          },
          imagePart(imageBase64),
        ],
        maxTokens: 600,
        label: 'extractTodaysMeal',
      });
      return { data, source: 'groq' };
    } catch (err) {
      console.warn('[ai] extractTodaysMeal falling back to mock:', err instanceof Error ? err.message : err);
    }
  }
  return { data: mockTodaysMeal(), source: 'mock' };
}

export async function generateSlotNudge(input: NudgeInput): Promise<AiResult<string>> {
  if (getClient()) {
    try {
      const data = await callJson(nudgeSchema, {
        model: aiConfig().textModel,
        system:
          'You write one short push notification for MessBunk, a food-delivery feature for hostel students in India. ' +
          'Tone: clear, friendly and professional. Plain English only: no slang, no Hinglish, no emojis, no exclamation marks. Maximum 90 characters. Reply with ONLY JSON {"nudge":"..."}.',
        user:
          `Hostel: ${input.hostel}\nTonight's mess dinner: ${input.dishes.join(', ')}\n` +
          `Mess Score: ${input.messScore ?? 'n/a'}/5\nHostel-mates already joined: ${input.joined === 0 ? 'none yet (do not mention a count)' : input.joined}\nOrder cutoff: ${input.cutoff}\n` +
          'Write the notification.',
        maxTokens: 400,
        label: 'generateSlotNudge',
      });
      return { data: truncateNudge(data.nudge), source: 'groq' };
    } catch (err) {
      console.warn('[ai] generateSlotNudge falling back to mock:', err instanceof Error ? err.message : err);
    }
  }
  return { data: mockNudge(input), source: 'mock' };
}

export async function explainDemand(input: ExplainInput): Promise<AiResult<string>> {
  if (getClient()) {
    try {
      const data = await callJson(explainSchema, {
        model: aiConfig().textModel,
        system:
          'You are an analyst for a campus delivery team. Explain a demand prediction in ONE sentence of at most 150 characters, plain English, no emojis. ' +
          'Reply with ONLY JSON {"reason":"..."}.',
        user:
          `Hostel: ${input.hostel}\nPredicted Mess Score tomorrow: ${input.messScore.toFixed(1)}/5\nTomorrow's dinner: ${input.dishes.join(', ')}\n` +
          `Past same-weekday nights (simulated data): ${input.history.map((h) => `${h.date} score ${h.score} -> ${h.orders} orders`).join('; ') || 'none'}\n` +
          'Why is demand predicted to be what it is?',
        maxTokens: 500,
        label: 'explainDemand',
      });
      return { data: data.reason.replace(/\s+/g, ' ').trim().slice(0, 180), source: 'groq' };
    } catch (err) {
      console.warn('[ai] explainDemand falling back to mock:', err instanceof Error ? err.message : err);
    }
  }
  return { data: mockExplain(input), source: 'mock' };
}
