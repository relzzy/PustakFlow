import {
  DEFAULT_PLATFORM_FLAGS,
  findMatchingFeatures,
  resolveFeatureStatuses,
  type PlatformFeatureFlags,
} from '@/lib/platform/catalog';
import {
  sanitizeToolCalls,
  type SmritiPlatformContext,
  type SmritiPlatformResponse,
  type SmritiToolCall,
} from '@/lib/smriti-tools';

function wantsEnable(q: string): boolean {
  return /\b(?:turn on|enable|activate|switch on|open up|start)\b/.test(q);
}

function wantsDisable(q: string): boolean {
  return /\b(?:turn off|disable|deactivate|switch off|pause|close)\b/.test(q);
}

function wantsNavigate(q: string): boolean {
  return /^(?:open|go to|take me to|show me|navigate to|visit)\b/.test(q);
}

/**
 * Deterministic local assistant for platform status, feature discovery, and direct UI commands.
 * Used both as an instant zero-latency handler and as a reliable fallback when cloud AI is offline.
 */
export function answerPlatformLocally(
  rawQuestion: string,
  context: SmritiPlatformContext,
  flags: PlatformFeatureFlags = DEFAULT_PLATFORM_FLAGS,
): SmritiPlatformResponse {
  const q = rawQuestion.trim().toLowerCase().replace(/[?.!]+$/, '');
  const features = resolveFeatureStatuses(flags);
  const byId = new Map(features.map((f) => [f.id, f]));
  const toolCalls: SmritiToolCall[] = [];
  const lines: string[] = [];

  // 1. Appearance commands
  const appearancePatch: {
    theme?: 'paper' | 'night';
    font?: 'Serif' | 'Sans';
    size?: number;
    spacing?: 'Tight' | 'Regular' | 'Loose';
    width?: 'Narrow' | 'Medium' | 'Wide';
  } = {};
  if (/\b(?:dark|night)(?:\s+mode|\s+theme)?\b/.test(q) && (wantsEnable(q) || /\b(?:switch|change|use|set|make)\b/.test(q) || /^(?:dark|night)\s+mode$/.test(q))) {
    appearancePatch.theme = 'night';
  } else if (/\b(?:light|paper)(?:\s+mode|\s+theme)?\b/.test(q) && (wantsEnable(q) || /\b(?:switch|change|use|set|make)\b/.test(q) || /^(?:light|paper)\s+mode$/.test(q))) {
    appearancePatch.theme = 'paper';
  }
  if (/\bsans\b/.test(q) && /\b(?:font|switch|change|use|set)\b/.test(q)) {
    appearancePatch.font = 'Sans';
  } else if (/\bserif\b/.test(q) && /\b(?:font|switch|change|use|set)\b/.test(q)) {
    appearancePatch.font = 'Serif';
  }
  if (/\b(?:bigger|larger|increase)\s+(?:text|font)\b/.test(q)) {
    appearancePatch.size = Math.min(6, context.appearance.size + 1);
  } else if (/\b(?:smaller|decrease)\s+(?:text|font)\b/.test(q)) {
    appearancePatch.size = Math.max(-2, context.appearance.size - 1);
  }
  if (Object.keys(appearancePatch).length > 0) {
    toolCalls.push({ tool: 'set_appearance', ...appearancePatch });
    const parts = Object.entries(appearancePatch).map(([k, v]) => `${k} → ${v}`);
    lines.push(`Updated your appearance: ${parts.join(', ')}.`);
  }

  // 2. Language commands
  if (/\b(?:switch|change|set|use)\b.*\b(?:language|to)\b/.test(q) || /^(?:hindi|kannada|english)\b/.test(q)) {
    if (/\b(?:hindi|हिन्दी|hi)\b/.test(q)) {
      toolCalls.push({ tool: 'set_language', language: 'hi' });
      lines.push('Switched your language preference to Hindi (हिन्दी).');
    } else if (/\b(?:kannada|ಕನ್ನಡ|kn)\b/.test(q)) {
      toolCalls.push({ tool: 'set_language', language: 'kn' });
      lines.push('Switched your language preference to Kannada (ಕನ್ನಡ).');
    } else if (/\b(?:english|en)\b/.test(q)) {
      toolCalls.push({ tool: 'set_language', language: 'en' });
      lines.push('Switched your language preference to English.');
    }
  }

  // 3. Study plan mutations
  const hoursMatch = q.match(/\b(?:set|change|make)?\s*(?:my\s+)?(?:daily\s+)?(?:study\s+)?hours?(?:\s+per\s+day)?(?:\s+to)?\s+(\d+(?:\.\d+)?)\b|\bstudy\s+(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours)\b/);
  const dateMatch = q.match(/\bexam\s+(?:date\s+)?(?:to\s+|on\s+)?(\d{4}-\d{2}-\d{2})\b/);
  const sprintOn = /\b(?:emergency\s+sprint|exam\s+tomorrow)\b/.test(q) && wantsEnable(q);
  const sprintOff = /\b(?:emergency\s+sprint|exam\s+tomorrow)\b/.test(q) && wantsDisable(q);
  if (hoursMatch || dateMatch || sprintOn || sprintOff) {
    const rawHours = hoursMatch ? Number(hoursMatch[1] ?? hoursMatch[2]) : undefined;
    const hoursPerDay =
      rawHours !== undefined && Number.isFinite(rawHours)
        ? Math.min(12, Math.max(0.5, Math.round(rawHours * 2) / 2))
        : undefined;
    const examDate = dateMatch?.[1];
    const examTomorrow = sprintOn ? true : sprintOff ? false : undefined;
    toolCalls.push({
      tool: 'update_study_plan',
      ...(examDate ? { examDate } : {}),
      ...(hoursPerDay !== undefined ? { hoursPerDay } : {}),
      ...(examTomorrow !== undefined ? { examTomorrow } : {}),
    });
    const updates: string[] = [];
    if (hoursPerDay !== undefined) updates.push(`${hoursPerDay}h/day`);
    if (examDate) updates.push(`exam date ${examDate}`);
    if (examTomorrow === true) updates.push('emergency 1-day sprint ON');
    if (examTomorrow === false) updates.push('emergency 1-day sprint OFF');
    lines.push(`Updated your study plan (${updates.join(', ')}).`);
  }

  // 4. Display name command
  const nameMatch = rawQuestion.trim().match(/^(?:call me|change my name to|set my name to)\s+([A-Za-z][A-Za-z0-9 '\-]{0,48})[?.!]*$/i);
  if (nameMatch) {
    const nextName = nameMatch[1].trim();
    toolCalls.push({ tool: 'update_display_name', displayName: nextName });
    lines.push(
      context.signedIn
        ? `Updating your display name to ${nextName}.`
        : 'Sign in on Profile to save a display name.',
    );
  }

  // 5. Server-gated feature flag requests (never fake-toggle server env!)
  const askedToggle = wantsEnable(q) || wantsDisable(q);
  const desiredState = wantsDisable(q) ? 'off' : 'on';
  if (askedToggle && /\b(?:rooms?|live chat|group chat)\b/.test(q)) {
    const rooms = byId.get('live-rooms')!;
    toolCalls.push({
      tool: 'report_server_flag',
      featureId: 'live-rooms',
      envVar: 'PUSTAKFLOW_ROOMS_ENABLED',
      desiredState,
      currentState: rooms.status,
      explanation: `Live Rooms is controlled on the server via PUSTAKFLOW_ROOMS_ENABLED=1 (pilot decision: ${flags.roomsDecision}). Client chat cannot modify server env vars; update it in Vercel / .env.local and redeploy.`,
    });
    lines.push(
      `Live Rooms is currently ${flags.rooms ? 'ON' : 'OFF'} on this server. Because it is a server-wide setting, Smriti cannot flip PUSTAKFLOW_ROOMS_ENABLED from the browser — set PUSTAKFLOW_ROOMS_ENABLED=${desiredState === 'on' ? '1' : '0'} in your Vercel project env vars (or .env.local) and redeploy.`,
    );
    toolCalls.push({ tool: 'navigate', route: '/rooms', label: 'Open Rooms', auto: false });
  } else if (askedToggle && /\b(?:progress sync|sync)\b/.test(q)) {
    const sync = byId.get('progress-sync')!;
    toolCalls.push({
      tool: 'report_server_flag',
      featureId: 'progress-sync',
      envVar: 'PUSTAKFLOW_SYNC_ENABLED',
      desiredState,
      currentState: sync.status,
      explanation:
        'Cross-device progress sync is controlled by PUSTAKFLOW_SYNC_ENABLED=1 on the server.',
    });
    lines.push(
      `Progress Sync is currently ${flags.progressSync ? 'ON' : 'OFF'} on this server. Change PUSTAKFLOW_SYNC_ENABLED=${desiredState === 'on' ? '1' : '0'} in server environment variables to toggle it.`,
    );
  } else if (askedToggle && /\b(?:school cohort|school pilot|cbse|minor)\b/.test(q)) {
    const school = byId.get('school-cohorts')!;
    toolCalls.push({
      tool: 'report_server_flag',
      featureId: 'school-cohorts',
      envVar: 'PUSTAKFLOW_SCHOOL_PILOT_ENABLED',
      desiredState,
      currentState: school.status,
      explanation:
        'School cohorts are locked behind PUSTAKFLOW_SCHOOL_PILOT_ENABLED pending guardian-consent and safety approval.',
    });
    lines.push(
      `School Cohorts are currently ${flags.schoolPilot ? 'ON' : 'OFF'}. They stay isolated from adult rooms and require server-side safety approval before enabling.`,
    );
  }

  // If we already handled a direct mutation cleanly (and no extra info query was asked), return it!
  if (lines.length > 0 && !/\b(?:where|status|which|what|how)\b/.test(q)) {
    return {
      answer: lines.join(' '),
      toolCalls: sanitizeToolCalls(toolCalls, context),
      source: 'local',
      features,
    };
  }

  // 6. Live Rooms / track chat questions
  if (/\b(?:live chat|rooms?|group chat|talk to people|similar track|peers?|community|course chat)\b/.test(q)) {
    const trackLine =
      context.tracks.length > 0
        ? `Your saved track: ${context.tracks[0]}.`
        : 'You have not picked a learning path yet — choose one in Profile so Rooms can match your course.';
    const statusLine = flags.rooms
      ? `Live Rooms is ON on this server${
          context.roomsSummary
            ? ` (${context.roomsSummary.joinedCount} joined, ${context.roomsSummary.availableCount} available)`
            : ''
        }.`
      : `Live Rooms is built and visible in the main nav under Rooms (/rooms), but it is currently switched OFF on this server (PUSTAKFLOW_ROOMS_ENABLED=1 is not set; pilot decision: ${flags.roomsDecision}).`;
    const safetyLine = context.hasSchoolTrack
      ? ' Because your track is a school/minor cohort, it is kept separate from adult Live Rooms until PUSTAKFLOW_SCHOOL_PILOT_ENABLED is approved.'
      : '';
    lines.push(`${statusLine} ${trackLine}${safetyLine}`);
    toolCalls.push({
      tool: 'navigate',
      route: '/rooms',
      label: 'Open Rooms',
      auto: wantsNavigate(q),
    });
    if (context.tracks.length === 0) {
      toolCalls.push({
        tool: 'navigate',
        route: '/profile',
        label: 'Choose learning path',
        auto: false,
      });
    }
    return {
      answer: lines.join(' '),
      toolCalls: sanitizeToolCalls(toolCalls, context),
      source: 'local',
      features,
    };
  }

  // 7. Direct navigation requests
  if (wantsNavigate(q)) {
    const docMatch = context.documents.find((d) =>
      q.includes(d.title.toLowerCase()),
    );
    if (docMatch) {
      toolCalls.push({
        tool: 'navigate',
        route: `/read/${encodeURIComponent(docMatch.id)}`,
        label: `Open ${docMatch.title}`,
        auto: true,
      });
      return {
        answer: `Opening ${docMatch.title} in the reader.`,
        toolCalls: sanitizeToolCalls(toolCalls, context),
        source: 'local',
        features,
      };
    }
    const targets: Array<[RegExp, string, string]> = [
      [/\b(?:today|review|flashcards?)\b/, '/today', 'Open Today'],
      [/\b(?:study plan|plan|schedule)\b/, '/study-plan', 'Open Study plan'],
      [/\b(?:rooms?|live chat|group chat|chat)\b/, '/rooms', 'Open Rooms'],
      [/\b(?:profile|account|learning path|track|settings)\b/, '/profile', 'Open Profile'],
      [/\b(?:sign in|login|auth)\b/, '/auth', 'Sign in'],
      [/\b(?:library|home|books|documents)\b/, '/', 'Open Library'],
    ];
    for (const [re, route, label] of targets) {
      if (re.test(q)) {
        toolCalls.push({ tool: 'navigate', route, label, auto: true });
        return {
          answer: `${label} (${route}).`,
          toolCalls: sanitizeToolCalls(toolCalls, context),
          source: 'local',
          features,
        };
      }
    }
  }

  // 8. Full platform feature status / capabilities overview
  if (/\b(?:status|flags?|features?|what(?:'s| is) (?:on|off|enabled|disabled)|what can you do|help|capabilities|tools|platform|overview)\b/.test(q)) {
    const serverSummary = [
      `Live Rooms: ${flags.rooms ? 'ON' : 'OFF (PUSTAKFLOW_ROOMS_ENABLED)'}`,
      `School Cohorts: ${flags.schoolPilot ? 'ON' : 'OFF (gated)'}`,
      `Smriti AI: ${flags.smritiFollowup && flags.sarvamAi ? 'ON' : 'Local only'}`,
      `Sarvam AI: ${flags.paidDisabled ? 'PAUSED' : flags.sarvamAi ? 'ON' : 'OFF'}`,
      `Progress Sync: ${flags.progressSync ? 'ON' : 'OFF (PUSTAKFLOW_SYNC_ENABLED)'}`,
    ].join(' · ');
    const answer = [
      `Here is the live platform status: ${serverSummary}.`,
      `You have ${context.documentCount} local document${context.documentCount === 1 ? '' : 's'}, theme is ${context.appearance.theme}, language is ${context.language.toUpperCase()}.`,
      'I can open pages, switch theme/font/text size, change language, update your study plan (hours, exam date, emergency sprint), update your display name when signed in, and show live status for server-gated features.',
    ].join(' ');
    return {
      answer,
      toolCalls: sanitizeToolCalls(
        [
          { tool: 'navigate', route: '/rooms', label: 'Open Rooms', auto: false },
          { tool: 'navigate', route: '/study-plan', label: 'Open Study plan', auto: false },
          { tool: 'navigate', route: '/profile', label: 'Open Profile', auto: false },
        ],
        context,
      ),
      source: 'local',
      features,
    };
  }

  // 9. Match specific features from catalog
  const matches = findMatchingFeatures(q);
  if (matches.length > 0) {
    const top = matches.slice(0, 2);
    const details = top.map((m) => {
      const live = byId.get(m.id);
      return `${m.name} (${live?.statusLabel ?? 'Available'}): ${m.summary} Find it at: ${m.whereToFind}`;
    });
    for (const m of top) {
      if (m.route) {
        toolCalls.push({
          tool: 'navigate',
          route: m.route,
          label: `Open ${m.name}`,
          auto: false,
        });
      }
    }
    return {
      answer: details.join(' '),
      toolCalls: sanitizeToolCalls(toolCalls, context),
      source: 'local',
      features,
    };
  }

  return {
    answer: `PustakFlow has Library (/), Today (/today), Study plan (/study-plan), Live Rooms (/rooms — currently ${flags.rooms ? 'ON' : 'OFF'}), and Profile (/profile). Ask me where any feature lives, its live status, or tell me to switch theme, language, font, or study plan settings.`,
    toolCalls: sanitizeToolCalls(
      [
        { tool: 'navigate', route: '/rooms', label: 'Open Rooms', auto: false },
        { tool: 'navigate', route: '/profile', label: 'Open Profile', auto: false },
      ],
      context,
    ),
    source: 'local',
    features,
  };
}
