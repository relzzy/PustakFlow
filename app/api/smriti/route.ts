import { isSmritiEnabled, smritiRequest } from '@/lib/server/smriti';
import { readPlatformFeatureFlags } from '@/lib/server/platform-status';
import { available, reply } from '@/lib/server/sarvam';
import { getVerifiedServerUser } from '@/lib/supabase/server';
import { makeSmritiError } from '@/lib/smriti-contract';

export async function GET() {
  const enabled = isSmritiEnabled() && !available();
  const features = readPlatformFeatureFlags();
  const { user } = await getVerifiedServerUser();
  if (!user) {
    return reply({
      enabled,
      features: {
        smritiFollowup: features.smritiFollowup,
        sarvamAi: features.sarvamAi,
        paidDisabled: features.paidDisabled,
        rooms: features.rooms,
      },
    });
  }
  return reply({
    enabled,
    features,
  });
}

export async function POST(request: Request) {
  if (!isSmritiEnabled()) return smritiRequest(request);
  if (!request.headers.has('x-smriti-account')) {
    return smritiRequest(request, { guest: true, maxRetries: 0 });
  }
  // Auth cookies can change in a second tab while a passage is being reviewed.
  // Compare against the verified user, never use the header as authentication.
  const { user } = await getVerifiedServerUser();
  if (!user || request.headers.get('x-smriti-account') !== user.id) {
    return reply(makeSmritiError('invalid_request', 'Sign in to the same account again.', false), 401);
  }
  return smritiRequest(request);
}
