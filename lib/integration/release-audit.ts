import { getLocaleCompletenessReport, INTERFACE_COPY_AUDIT } from '@/lib/interface-copy';
import { PAPER_NIGHT_CONTRAST_NOTES } from '@/components/accessibility/contrast';
import { ROOMS_PILOT_DECISION } from '@/lib/integration/rooms-pilot';

export type FeatureSwitchEntry = {
  id: string;
  feature: string;
  envVar: string;
  defaultState: 'off' | 'local-only' | 'on';
  enableValue: string;
  disableAction: string;
  independent: boolean;
};

export const FEATURE_SWITCH_INVENTORY: readonly FeatureSwitchEntry[] = Object.freeze([
  {
    id: 'paid-sarvam',
    feature: 'Paid Sarvam AI & OCR routes',
    envVar: 'PUSTAKFLOW_DISABLE_PAID',
    defaultState: 'local-only',
    enableValue: 'unset (and PUSTAKFLOW_ALLOW_HOSTED=1 for hosted)',
    disableAction: 'Set PUSTAKFLOW_DISABLE_PAID=1 to pause all paid routes immediately.',
    independent: true,
  },
  {
    id: 'smriti-followup',
    feature: 'Bounded Smriti follow-up conversation',
    envVar: 'SMRITI_FOLLOWUP_ENABLED',
    defaultState: 'off',
    enableValue: 'true',
    disableAction: 'Unset SMRITI_FOLLOWUP_ENABLED (or set != true); /api/smriti returns 503.',
    independent: true,
  },
  {
    id: 'progress-sync',
    feature: 'Opt-in cross-device allowlisted progress sync',
    envVar: 'PUSTAKFLOW_SYNC_ENABLED',
    defaultState: 'off',
    enableValue: '1',
    disableAction: 'Unset PUSTAKFLOW_SYNC_ENABLED; /api/progress returns 503.',
    independent: true,
  },
  {
    id: 'live-rooms',
    feature: 'Invite-only adult Live Rooms pilot',
    envVar: 'PUSTAKFLOW_ROOMS_ENABLED',
    defaultState: 'off',
    enableValue: '1',
    disableAction: 'Unset PUSTAKFLOW_ROOMS_ENABLED; /rooms shows quiet placeholder and /api/rooms/** returns 503.',
    independent: true,
  },
  {
    id: 'school-cohorts',
    feature: 'Managed school cohorts (CHE-44)',
    envVar: 'PUSTAKFLOW_SCHOOL_PILOT_ENABLED',
    defaultState: 'off',
    enableValue: 'gated (requires safety, guardian & human approval)',
    disableAction: 'Remains permanently disabled until CHE-44 sign-off.',
    independent: true,
  },
  {
    id: 'minor-cloud-personalization',
    feature: 'Cloud personalization for minors',
    envVar: '(DB CHECK constraint cloud_personalization_allowed = false)',
    defaultState: 'off',
    enableValue: 'not allowed pending safety review',
    disableAction: 'Enforced false at Postgres schema level.',
    independent: true,
  },
]);

export const SUPPORTED_RELEASE_ROUTES = [
  { route: '/', file: 'app/(desk)/page.tsx', publicNav: true },
  { route: '/today', file: 'app/(desk)/today/page.tsx', publicNav: true },
  { route: '/study-plan', file: 'app/(desk)/study-plan/page.tsx', publicNav: true },
  { route: '/profile', file: 'app/(desk)/profile/page.tsx', publicNav: true },
  { route: '/read', file: 'app/read/page.tsx', publicNav: false },
  { route: '/auth', file: 'app/auth/page.tsx', publicNav: false },
  { route: '/rooms', file: 'app/(desk)/rooms/page.tsx', publicNav: false },
] as const;

export const RELEASE_AUDIT_RECORD = Object.freeze({
  version: '0.1.0',
  candidateBaseSha: 'a5a9e270ba1bc797c85717493f490952efd9aaa0',
  auditedAt: '2026-12-26',
  approver: 'Relzzy (explicit human approval required before any production activation)',
  monitoringOwner: 'Relzzy (metadata-only server logs; zero document content or keys)',
  roomsDecision: ROOMS_PILOT_DECISION.decision,
  expansionPolicy:
    'Phased adult room expansion only for staffed, invite-only rooms with verified demand and active primary + backup moderator coverage. Minors excluded.',
  rollback: [
    'Immediate AI kill switch: set PUSTAKFLOW_DISABLE_PAID=1.',
    'Immediate feature isolation: unset SMRITI_FOLLOWUP_ENABLED, PUSTAKFLOW_SYNC_ENABLED, or PUSTAKFLOW_ROOMS_ENABLED independently.',
    'Code rollback: redeploy previous verified main commit on Vercel.',
    'DB rollback (if required): drop CHE-32 tables via comment block in 20261226000004_progress_sync_schema.sql.',
  ],
  unrunChecks: [
    'Physical phone selection-handle QA (iOS Safari & Android Chrome) across en/kn/hi.',
    'Live Google OAuth two-tab session isolation walkthrough (A -> sign out -> B -> guest).',
    'Live two-client Supabase Realtime Rooms + ban-while-connected moderation drill.',
    'Live provider-outage / 429 quota-exhaustion rehearsal against staging Sarvam key.',
  ],
  ownerFollowUps: INTERFACE_COPY_AUDIT.map((item) => ({
    screen: item.screen,
    owner: item.owner,
    status: item.status,
  })),
});

export type ReleaseAuditSummary = {
  localesComplete: boolean;
  contrastPairsAllPass: boolean;
  roomsStillOnHold: boolean;
  allSensitiveSwitchesIndependent: boolean;
  totalCopyKeys: number;
  failingContrastIds: string[];
};

export function auditReleaseReadiness(): ReleaseAuditSummary {
  const localeReport = getLocaleCompletenessReport();
  const localesComplete = Object.values(localeReport.byLocale).every((entry) => entry.complete);

  const failingContrastIds: string[] = [];
  for (const theme of ['paper', 'night'] as const) {
    for (const pair of PAPER_NIGHT_CONTRAST_NOTES[theme]) {
      if (!pair.meetsTarget) failingContrastIds.push(pair.id);
    }
  }

  return {
    localesComplete,
    contrastPairsAllPass: failingContrastIds.length === 0,
    roomsStillOnHold: ROOMS_PILOT_DECISION.decision === 'HOLD',
    allSensitiveSwitchesIndependent: FEATURE_SWITCH_INVENTORY.every((s) => s.independent),
    totalCopyKeys: localeReport.totalKeys,
    failingContrastIds,
  };
}
