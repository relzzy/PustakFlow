import 'server-only';
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { makeSmritiError, type SmritiRequest } from '../../smriti-contract';
import { configuredUsageStore, reply, usagePolicy } from '../sarvam';

// Only the short, anonymous excerpt shape emitted by the companion is public.
// Do not forward optional account fields, identifiers or conversation history.
export async function checkGuestQuestion(req: Request, input: SmritiRequest) {
  const p = input.passage;
  if (
    !p ||
    input.compare ||
    input.turns ||
    input.preferences ||
    input.voiceTranscript ||
    input.level !== 'standard' ||
    p.docId !== 'excerpt' ||
    p.revision !== 'source-1' ||
    p.title !== undefined ||
    p.text.length > 1100 ||
    p.parts.length !== 1 ||
    p.parts[0].index !== 0 ||
    p.parts[0].text !== p.text
  ) {
    return reply(
      makeSmritiError('invalid_request', 'Guests can ask about one approved excerpt only.', false),
      400,
    );
  }

  // Trust only the deployment platform's overwritten address header. Elsewhere
  // share one conservative bucket instead of trusting client forwarding headers.
  const ip =
    process.env.VERCEL === '1'
      ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ?? ''
      : '';
  const key = createHmac('sha256', process.env.SARVAM_API_KEY!)
    .update('smriti-guest:' + (ip && isIP(ip) ? ip : 'shared'))
    .digest('hex');
  const policy = { ...usagePolicy('smriti-guest:' + key), hourlyUnits: 5 };
  const usage = await configuredUsageStore().consume(policy, 1);
  if (usage.allowed) return;
  const unavailable = usage.reason === 'backend-unavailable';
  return reply(
    makeSmritiError(
      unavailable ? 'upstream_error' : 'quota_exceeded',
      unavailable ? 'Guest answers are temporarily unavailable.' : 'Guest question limit reached.',
      true,
    ),
    unavailable ? 503 : 429,
    { 'Retry-After': String(usage.retryAfterSeconds) },
  );
}
