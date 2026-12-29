import { z } from 'zod';
import {
  PLATFORM_FEATURES,
  type FeatureStatusSummary,
  type PlatformFeatureId,
  type PlatformRoute,
} from '@/lib/platform/catalog';

export const ALLOWED_STATIC_ROUTES: readonly PlatformRoute[] = [
  '/',
  '/today',
  '/study-plan',
  '/rooms',
  '/profile',
  '/auth',
];

export const smritiAppearancePatchSchema = z
  .object({
    theme: z.enum(['paper', 'night']).optional(),
    font: z.enum(['Serif', 'Sans']).optional(),
    size: z.number().int().min(-2).max(6).optional(),
    spacing: z.enum(['Tight', 'Regular', 'Loose']).optional(),
    width: z.enum(['Narrow', 'Medium', 'Wide']).optional(),
  })
  .strict();

export const smritiPlatformContextSchema = z
  .object({
    signedIn: z.boolean(),
    displayName: z.string().max(80).optional(),
    language: z.enum(['en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od']),
    tracks: z.array(z.string().max(160)).max(6).default([]),
    hasSchoolTrack: z.boolean().default(false),
    documentCount: z.number().int().min(0).max(5000).default(0),
    documents: z
      .array(
        z
          .object({
            id: z.string().min(1).max(128),
            title: z.string().min(1).max(160),
            kind: z.string().max(24),
          })
          .strict(),
      )
      .max(25)
      .default([]),
    currentPath: z.string().max(200).default('/'),
    appearance: z
      .object({
        theme: z.enum(['paper', 'night']),
        font: z.enum(['Serif', 'Sans']),
        size: z.number().int().min(-2).max(6),
        spacing: z.enum(['Tight', 'Regular', 'Loose']),
        width: z.enum(['Narrow', 'Medium', 'Wide']),
      })
      .strict(),
    studyPlan: z
      .object({
        examDate: z.string().max(20),
        hoursPerDay: z.number().min(0.5).max(12),
        examTomorrow: z.boolean(),
        daysLeft: z.number().int().nullable(),
      })
      .strict()
      .optional(),
    roomsSummary: z
      .object({
        joinedCount: z.number().int().min(0).max(500),
        availableCount: z.number().int().min(0).max(500),
        sampleTitles: z.array(z.string().max(100)).max(6),
      })
      .strict()
      .optional(),
  })
  .strict();

export type SmritiPlatformContext = z.infer<typeof smritiPlatformContextSchema>;

const platformFeatureIds = PLATFORM_FEATURES.map((f) => f.id) as [
  PlatformFeatureId,
  ...PlatformFeatureId[],
];

export const smritiToolCallSchema = z.discriminatedUnion('tool', [
  z
    .object({
      tool: z.literal('navigate'),
      route: z.string().min(1).max(200),
      label: z.string().min(1).max(80),
      auto: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      tool: z.literal('set_appearance'),
      theme: z.enum(['paper', 'night']).optional(),
      font: z.enum(['Serif', 'Sans']).optional(),
      size: z.number().int().min(-2).max(6).optional(),
      spacing: z.enum(['Tight', 'Regular', 'Loose']).optional(),
      width: z.enum(['Narrow', 'Medium', 'Wide']).optional(),
    })
    .strict(),
  z
    .object({
      tool: z.literal('set_language'),
      language: z.enum(['en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od']),
    })
    .strict(),
  z
    .object({
      tool: z.literal('update_study_plan'),
      examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      hoursPerDay: z.number().min(0.5).max(12).optional(),
      examTomorrow: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      tool: z.literal('update_display_name'),
      displayName: z.string().trim().min(1).max(60),
    })
    .strict(),
  z
    .object({
      tool: z.literal('report_server_flag'),
      featureId: z.enum(platformFeatureIds),
      envVar: z.string().min(1).max(80),
      desiredState: z.enum(['on', 'off']),
      currentState: z.enum(['on', 'off', 'paused', 'locked']),
      explanation: z.string().min(1).max(320),
    })
    .strict(),
]);

export type SmritiToolCall = z.infer<typeof smritiToolCallSchema>;

export const smritiPlatformRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(500),
    language: z.enum(['en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od']).default('en'),
    context: smritiPlatformContextSchema,
  })
  .strict();

export type SmritiPlatformRequest = z.infer<typeof smritiPlatformRequestSchema>;

export type SmritiPlatformResponse = {
  answer: string;
  toolCalls: SmritiToolCall[];
  source: 'ai' | 'local';
  features: FeatureStatusSummary[];
};

export type SmritiToolExecutionRecord = {
  call: SmritiToolCall;
  status: 'applied' | 'ready' | 'info' | 'denied';
  message: string;
  undo?: () => void;
};

/**
 * Strictly validates that a navigation route is an allowlisted internal app path
 * or a known local document route `/read/<encodedId>`.
 */
export function isSafeInternalRoute(
  route: string,
  allowedDocIds: ReadonlySet<string>,
): boolean {
  if (!route || !route.startsWith('/') || route.startsWith('//')) return false;
  if (ALLOWED_STATIC_ROUTES.includes(route as PlatformRoute)) return true;
  if (route.startsWith('/read/')) {
    const rawId = route.slice('/read/'.length).split('?')[0]?.split('#')[0] ?? '';
    try {
      const decoded = decodeURIComponent(rawId);
      return Boolean(decoded) && allowedDocIds.has(decoded);
    } catch {
      return false;
    }
  }
  return false;
}

export function sanitizeToolCalls(
  calls: readonly SmritiToolCall[],
  context: SmritiPlatformContext,
): SmritiToolCall[] {
  const docIds = new Set(context.documents.map((d) => d.id));
  const out: SmritiToolCall[] = [];
  for (const call of calls) {
    if (out.length >= 5) break;
    if (call.tool === 'navigate') {
      if (!isSafeInternalRoute(call.route, docIds)) continue;
      out.push(call);
      continue;
    }
    if (call.tool === 'set_appearance') {
      const hasAny =
        call.theme !== undefined ||
        call.font !== undefined ||
        call.size !== undefined ||
        call.spacing !== undefined ||
        call.width !== undefined;
      if (!hasAny) continue;
      out.push(call);
      continue;
    }
    if (call.tool === 'update_study_plan') {
      const hasAny =
        call.examDate !== undefined ||
        call.hoursPerDay !== undefined ||
        call.examTomorrow !== undefined;
      if (!hasAny) continue;
      if (call.hoursPerDay !== undefined) {
        const rounded = Math.round(call.hoursPerDay * 2) / 2;
        out.push({ ...call, hoursPerDay: Math.min(12, Math.max(0.5, rounded)) });
        continue;
      }
      out.push(call);
      continue;
    }
    out.push(call);
  }
  return out;
}

export const SMRITI_PLATFORM_TOOL_DESCRIPTIONS = [
  'navigate(route, label, auto): Open an internal PustakFlow route (/, /today, /study-plan, /rooms, /profile, /auth, or /read/<docId>). Set auto=true only when the user explicitly asked to open/go to a page right now.',
  'set_appearance(theme?, font?, size?, spacing?, width?): Update Paper/Night theme, Serif/Sans font, text size (-2..6), spacing (Tight|Regular|Loose), or width (Narrow|Medium|Wide).',
  'set_language(language): Switch interface/answer language (en, hi, bn, ta, te, kn, ml, mr, gu, pa, or od).',
  'update_study_plan(examDate?, hoursPerDay?, examTomorrow?): Update local study plan settings (YYYY-MM-DD date, 0.5..12h in 0.5h steps, emergency sprint boolean).',
  'update_display_name(displayName): Update display name for a signed-in user.',
  'report_server_flag(featureId, envVar, desiredState, currentState, explanation): Use whenever the user asks to enable/disable a server-gated feature flag. Never claim you flipped a server environment variable.',
] as const;

export const smritiPlatformModelSchema = {
  type: 'json_schema',
  json_schema: {
    name: 'smriti_platform_assistant',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        answer: { type: 'string' },
        toolCalls: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              tool: {
                type: 'string',
                enum: [
                  'navigate',
                  'set_appearance',
                  'set_language',
                  'update_study_plan',
                  'update_display_name',
                  'report_server_flag',
                ],
              },
              route: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              label: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              auto: { anyOf: [{ type: 'boolean' }, { type: 'null' }] },
              theme: { anyOf: [{ type: 'string', enum: ['paper', 'night'] }, { type: 'null' }] },
              font: { anyOf: [{ type: 'string', enum: ['Serif', 'Sans'] }, { type: 'null' }] },
              size: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
              spacing: {
                anyOf: [{ type: 'string', enum: ['Tight', 'Regular', 'Loose'] }, { type: 'null' }],
              },
              width: {
                anyOf: [{ type: 'string', enum: ['Narrow', 'Medium', 'Wide'] }, { type: 'null' }],
              },
              language: {
                anyOf: [
                  {
                    type: 'string',
                    enum: ['en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od'],
                  },
                  { type: 'null' },
                ],
              },
              examDate: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              hoursPerDay: { anyOf: [{ type: 'number' }, { type: 'null' }] },
              examTomorrow: { anyOf: [{ type: 'boolean' }, { type: 'null' }] },
              displayName: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              featureId: {
                anyOf: [{ type: 'string', enum: platformFeatureIds }, { type: 'null' }],
              },
              envVar: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              desiredState: {
                anyOf: [{ type: 'string', enum: ['on', 'off'] }, { type: 'null' }],
              },
              currentState: {
                anyOf: [{ type: 'string', enum: ['on', 'off', 'paused', 'locked'] }, { type: 'null' }],
              },
              explanation: { anyOf: [{ type: 'string' }, { type: 'null' }] },
            },
            required: [
              'tool',
              'route',
              'label',
              'auto',
              'theme',
              'font',
              'size',
              'spacing',
              'width',
              'language',
              'examDate',
              'hoursPerDay',
              'examTomorrow',
              'displayName',
              'featureId',
              'envVar',
              'desiredState',
              'currentState',
              'explanation',
            ],
            additionalProperties: false,
          },
        },
      },
      required: ['answer', 'toolCalls'],
      additionalProperties: false,
    },
  },
} as const;

export function parseModelToolCalls(rawCalls: unknown): SmritiToolCall[] {
  if (!Array.isArray(rawCalls)) return [];
  const parsed: SmritiToolCall[] = [];
  for (const item of rawCalls) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const tool = obj.tool;
    let candidate: unknown;
    if (tool === 'navigate' && typeof obj.route === 'string' && typeof obj.label === 'string') {
      candidate = {
        tool,
        route: obj.route.trim(),
        label: obj.label.trim().slice(0, 80),
        ...(typeof obj.auto === 'boolean' ? { auto: obj.auto } : {}),
      };
    } else if (tool === 'set_appearance') {
      candidate = {
        tool,
        ...(obj.theme != null ? { theme: obj.theme } : {}),
        ...(obj.font != null ? { font: obj.font } : {}),
        ...(typeof obj.size === 'number' ? { size: obj.size } : {}),
        ...(obj.spacing != null ? { spacing: obj.spacing } : {}),
        ...(obj.width != null ? { width: obj.width } : {}),
      };
    } else if (tool === 'set_language' && obj.language != null) {
      candidate = { tool, language: obj.language };
    } else if (tool === 'update_study_plan') {
      candidate = {
        tool,
        ...(typeof obj.examDate === 'string' ? { examDate: obj.examDate.trim() } : {}),
        ...(typeof obj.hoursPerDay === 'number' ? { hoursPerDay: obj.hoursPerDay } : {}),
        ...(typeof obj.examTomorrow === 'boolean' ? { examTomorrow: obj.examTomorrow } : {}),
      };
    } else if (tool === 'update_display_name' && typeof obj.displayName === 'string') {
      candidate = { tool, displayName: obj.displayName.trim() };
    } else if (
      tool === 'report_server_flag' &&
      obj.featureId != null &&
      typeof obj.envVar === 'string' &&
      obj.desiredState != null &&
      obj.currentState != null &&
      typeof obj.explanation === 'string'
    ) {
      candidate = {
        tool,
        featureId: obj.featureId,
        envVar: obj.envVar.trim(),
        desiredState: obj.desiredState,
        currentState: obj.currentState,
        explanation: obj.explanation.trim().slice(0, 320),
      };
    }
    if (!candidate) continue;
    const checked = smritiToolCallSchema.safeParse(candidate);
    if (checked.success) parsed.push(checked.data);
  }
  return parsed;
}
