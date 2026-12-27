import 'server-only';
import { available, isHosted, isPaidDisabled } from './sarvam';
import { isSmritiEnabled } from './smriti';
import { isSchoolPilotEnabled } from '../cohorts';
import { isRoomsPilotEnabled, ROOMS_PILOT_DECISION } from '../integration/rooms-pilot';
import { isSupabaseConfigured } from '../supabase/config';
import type { PlatformFeatureFlags } from '../platform/catalog';

/**
 * Safe, non-secret snapshot of live server-side feature flags.
 * Never returns API keys, origins, service credentials, or user data.
 */
export function readPlatformFeatureFlags(
  env: Record<string, string | undefined> = process.env,
): PlatformFeatureFlags {
  return {
    smritiFollowup: isSmritiEnabled(),
    sarvamAi: !available(),
    paidDisabled: isPaidDisabled(),
    hostedMode: isHosted(),
    rooms: isRoomsPilotEnabled(env),
    schoolPilot: isSchoolPilotEnabled(env),
    progressSync: env.PUSTAKFLOW_SYNC_ENABLED?.trim() === '1',
    supabaseAuth: isSupabaseConfigured(),
    minorCloudPersonalization: false,
    roomsDecision: ROOMS_PILOT_DECISION.decision,
  };
}
