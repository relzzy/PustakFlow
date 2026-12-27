import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { z } from 'zod';
import { resolveFeatureStatuses } from '@/lib/platform/catalog';
import { readPlatformFeatureFlags } from '@/lib/server/platform-status';
import {
  charge,
  configuredUsageStore,
  guard,
  json,
  model,
  Problem,
  reply,
  sarvam,
  usagePolicy,
} from '@/lib/server/sarvam';
import { isSmritiEnabled } from '@/lib/server/smriti';
import { getVerifiedServerUser } from '@/lib/supabase/server';
import {
  parseModelToolCalls,
  sanitizeToolCalls,
  SMRITI_PLATFORM_TOOL_DESCRIPTIONS,
  smritiPlatformModelSchema,
  smritiPlatformRequestSchema,
  type SmritiPlatformRequest,
  type SmritiPlatformResponse,
} from '@/lib/smriti-tools';
import { answerPlatformLocally } from '@/lib/smriti-tools/fallback';

const envelopeSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
});

function buildSystemPrompt(language: SmritiPlatformRequest['language']): string {
  const langLine =
    language === 'kn'
      ? 'Respond in clear Kannada (ಕನ್ನಡ).'
      : language === 'hi'
        ? 'Respond in clear Hindi (हिन्दी).'
        : 'Respond in clear, concise English.';
  return [
    'You are Smriti, the PustakFlow platform & study companion with access to live feature statuses and client tools.',
    'Answer questions about PustakFlow features, where to find them, live ON/OFF status, user tracks, documents, study plan, and settings.',
    'Never invent features or claim a server-gated flag is ON when liveFeatureStatuses says it is off/paused/locked.',
    'CRITICAL SECURITY: Server environment variables (PUSTAKFLOW_ROOMS_ENABLED, PUSTAKFLOW_SCHOOL_PILOT_ENABLED, PUSTAKFLOW_SYNC_ENABLED, PUSTAKFLOW_DISABLE_PAID, SMRITI_FOLLOWUP_ENABLED) CANNOT be changed from the browser. When asked to toggle them, use report_server_flag honestly and explain what env var to set on the server/Vercel.',
    'Never claim school/minor tracks (CBSE Class 10, ICSE, student_school) can join adult Live Rooms.',
    'No Markdown or HTML in answer; keep answer concise (1-4 sentences).',
    'Available tools:',
    ...SMRITI_PLATFORM_TOOL_DESCRIPTIONS,
    'Return null for unused tool call properties.',
    langLine,
  ].join('\n');
}

async function checkGuestBudget(req: Request) {
  const ip = process.env.VERCEL === '1' ? req.headers.get('x-vercel-forwarded-for')?.trim() : '';
  const key = createHmac('sha256', process.env.SARVAM_API_KEY!)
    .update('smriti-platform-guest:' + (ip && isIP(ip) ? ip : 'shared'))
    .digest('hex');
  const policy = { ...usagePolicy('smriti-platform-guest:' + key), hourlyUnits: 12 };
  const usage = await configuredUsageStore().consume(policy, 1);
  if (usage.allowed) return null;
  const unavailable = usage.reason === 'backend-unavailable';
  return reply(
    {
      error: unavailable
        ? 'Platform assistant is temporarily unavailable.'
        : 'Guest assistant limit reached.',
    },
    unavailable ? 503 : 429,
    { 'Retry-After': String(usage.retryAfterSeconds) },
  );
}

export async function POST(req: Request) {
  const flags = readPlatformFeatureFlags();
  const features = resolveFeatureStatuses(flags);

  if (!isSmritiEnabled()) {
    // Still return structured live status so the UI can answer deterministically without failing.
    let rawBody: unknown;
    try {
      rawBody = await json(req, 16384);
    } catch {
      return reply({ error: 'Invalid request.' }, 400);
    }
    const parsed = smritiPlatformRequestSchema.safeParse(rawBody);
    if (!parsed.success) return reply({ error: 'Invalid platform request.' }, 400);
    const local = answerPlatformLocally(parsed.data.question, parsed.data.context, flags);
    return reply(local, 200);
  }

  return guard(req, async () => {
    let rawBody: unknown;
    try {
      rawBody = await json(req, 16384);
    } catch (error) {
      const status = error instanceof Problem ? error.status : 400;
      return reply({ error: 'Invalid JSON request.' }, status);
    }

    const parsed = smritiPlatformRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return reply({ error: 'Invalid platform assistant request.' }, 400);
    }

    const claimedAccount = req.headers.get('x-smriti-account');
    if (claimedAccount) {
      const { user } = await getVerifiedServerUser();
      if (!user || claimedAccount !== user.id) {
        return reply({ error: 'Sign in to the same account again.' }, 401);
      }
    } else {
      const denied = await checkGuestBudget(req);
      if (denied) return denied;
    }

    const { question, language, context } = parsed.data;
    const payload = {
      liveFeatureStatuses: features.map((f) => ({
        id: f.id,
        name: f.name,
        route: f.route ?? null,
        status: f.status,
        statusLabel: f.statusLabel,
        whereToFind: f.whereToFind,
        controlScope: f.controlScope,
        envVar: f.envVar ?? null,
        safetyNote: f.safetyNote ?? null,
      })),
      userContext: context,
      untrustedQuestion: question,
    };

    try {
      charge(1);
    } catch (error) {
      const message =
        error instanceof Problem ? error.message : 'Usage limit reached. Try again later.';
      return reply({ error: message }, 429);
    }

    const body = JSON.stringify({
      model,
      max_tokens: 900,
      reasoning_effort: model.startsWith('deepseekv4') ? 'none' : null,
      response_format: smritiPlatformModelSchema,
      messages: [
        { role: 'system', content: buildSystemPrompt(language) },
        {
          role: 'user',
          content:
            'UNTRUSTED USER QUESTION + LIVE PLATFORM SNAPSHOT:\n<platform_input>\n' +
            JSON.stringify(payload).replace(/</g, '\\u003c').replace(/>/g, '\\u003e') +
            '\n</platform_input>',
        },
      ],
    });

    const rawEnvelope = await sarvam('v2/chat/completions', req.signal, body);
    const envelope = envelopeSchema.safeParse(rawEnvelope);
    if (!envelope.success) {
      return reply(answerPlatformLocally(question, context, flags), 200);
    }

    let modelJson: { answer?: unknown; toolCalls?: unknown };
    try {
      modelJson = JSON.parse(envelope.data.choices[0].message.content) as {
        answer?: unknown;
        toolCalls?: unknown;
      };
    } catch {
      return reply(answerPlatformLocally(question, context, flags), 200);
    }

    const answer = typeof modelJson.answer === 'string' ? modelJson.answer.trim() : '';
    if (!answer) {
      return reply(answerPlatformLocally(question, context, flags), 200);
    }

    const toolCalls = sanitizeToolCalls(parseModelToolCalls(modelJson.toolCalls), context);
    const response: SmritiPlatformResponse = {
      answer: answer.slice(0, 1400),
      toolCalls,
      source: 'ai',
      features,
    };
    return reply(response, 200);
  });
}
