'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Check,
  Info,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { useAccount, type AccountPreferences, type SupportedLanguage } from '@/lib/auth';
import { describePath, pathFlags } from '@/lib/learning-paths/path';
import {
  resolveFeatureStatuses,
  type FeatureStatusSummary,
  type PlatformFeatureFlags,
} from '@/lib/platform/catalog';
import { useAppearance, type Entry } from '@/lib/session';
import { rawDaysBetweenIso } from '@/lib/study-plan';
import { useLocalIsoDay, useStudyPlanPrefs } from '@/lib/study-plan-store';
import {
  isSafeInternalRoute,
  type SmritiPlatformContext,
  type SmritiPlatformResponse,
  type SmritiToolCall,
  type SmritiToolExecutionRecord,
} from '@/lib/smriti-tools';
import { answerPlatformLocally } from '@/lib/smriti-tools/fallback';
import s from './companion.module.css';

type Props = {
  question: string;
  scope: string;
  path: string;
  entries: Entry[];
  member?: { account: string; preferences: AccountPreferences };
  language: SupportedLanguage;
  onGuestLanguageChange: (lang: SupportedLanguage) => void;
  flags: PlatformFeatureFlags;
  aiEnabled?: boolean;
  close: () => void;
};

const SUMMARY_FEATURE_IDS = new Set([
  'live-rooms',
  'smriti',
  'sarvam-ai',
  'progress-sync',
  'school-cohorts',
]);

export default function PlatformAssistant({
  question,
  scope,
  path,
  entries,
  member,
  language,
  onGuestLanguageChange,
  flags,
  aiEnabled,
  close,
}: Props) {
  const router = useRouter();
  const { saveLanguage, saveDisplayName } = useAccount();
  const { settings: appearance, change: changeAppearance } = useAppearance();
  const todayIso = useLocalIsoDay();
  const { prefs: planPrefs, updatePrefs } = useStudyPlanPrefs(scope, todayIso);

  const [response, setResponse] = useState<SmritiPlatformResponse | null>(null);
  const [executions, setExecutions] = useState<SmritiToolExecutionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [undone, setUndone] = useState<Record<number, boolean>>({});
  const latestRef = useRef({
    path,
    entries,
    member,
    language,
    flags,
    aiEnabled,
    appearance,
    planPrefs,
    todayIso,
    changeAppearance,
    onGuestLanguageChange,
    saveLanguage,
    saveDisplayName,
    updatePrefs,
    router,
    close,
  });
  useEffect(() => {
    latestRef.current = {
      path,
      entries,
      member,
      language,
      flags,
      aiEnabled,
      appearance,
      planPrefs,
      todayIso,
      changeAppearance,
      onGuestLanguageChange,
      saveLanguage,
      saveDisplayName,
      updatePrefs,
      router,
      close,
    };
  });

  const runKey = `${scope}|${question}`;

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    const snap = latestRef.current;

    async function executeTools(
      calls: SmritiToolCall[],
      docIds: ReadonlySet<string>,
    ): Promise<SmritiToolExecutionRecord[]> {
      const records: SmritiToolExecutionRecord[] = [];
      for (const call of calls) {
        if (call.tool === 'navigate') {
          if (!isSafeInternalRoute(call.route, docIds)) continue;
          if (call.auto && call.route !== snap.path) {
            records.push({
              call,
              status: 'applied',
              message: `Opening ${call.label} (${call.route})`,
            });
            setTimeout(() => {
              if (!controller.signal.aborted) {
                latestRef.current.close();
                latestRef.current.router.push(call.route);
              }
            }, 350);
          } else {
            records.push({
              call,
              status: 'ready',
              message: call.label,
            });
          }
          continue;
        }

        if (call.tool === 'set_appearance') {
          const prev = { ...snap.appearance };
          const patch = {
            ...(call.theme !== undefined ? { theme: call.theme } : {}),
            ...(call.font !== undefined ? { font: call.font } : {}),
            ...(call.size !== undefined ? { size: call.size } : {}),
            ...(call.spacing !== undefined ? { spacing: call.spacing } : {}),
            ...(call.width !== undefined ? { width: call.width } : {}),
          };
          snap.changeAppearance(patch);
          const labels = Object.entries(patch).map(([k, v]) => `${k}: ${v}`);
          records.push({
            call,
            status: 'applied',
            message: `Updated appearance (${labels.join(', ')})`,
            undo: () => latestRef.current.changeAppearance(prev),
          });
          continue;
        }

        if (call.tool === 'set_language') {
          const prevLang = snap.language;
          if (snap.member) {
            const result = await snap.saveLanguage(call.language);
            records.push({
              call,
              status: result.ok ? 'applied' : 'denied',
              message: result.ok
                ? `Saved language: ${call.language.toUpperCase()}`
                : result.error?.message || 'Could not update language.',
              undo: result.ok ? () => void latestRef.current.saveLanguage(prevLang) : undefined,
            });
          } else {
            snap.onGuestLanguageChange(call.language);
            records.push({
              call,
              status: 'applied',
              message: `Switched answer language to ${call.language.toUpperCase()}`,
              undo: () => latestRef.current.onGuestLanguageChange(prevLang),
            });
          }
          continue;
        }

        if (call.tool === 'update_study_plan') {
          const prevPlan = { ...snap.planPrefs };
          snap.updatePrefs((prev) => {
            const nextSprint =
              call.examTomorrow !== undefined ? call.examTomorrow : prev.examTomorrow;
            return {
              ...prev,
              ...(call.examDate ? { examDate: call.examDate } : {}),
              ...(call.hoursPerDay !== undefined ? { hoursPerDay: call.hoursPerDay } : {}),
              examTomorrow: nextSprint,
              sprintDate: nextSprint ? snap.todayIso : undefined,
            };
          });
          const details: string[] = [];
          if (call.hoursPerDay !== undefined) details.push(`${call.hoursPerDay}h/day`);
          if (call.examDate) details.push(`exam ${call.examDate}`);
          if (call.examTomorrow !== undefined)
            details.push(`sprint ${call.examTomorrow ? 'ON' : 'OFF'}`);
          records.push({
            call,
            status: 'applied',
            message: `Updated study plan (${details.join(', ')})`,
            undo: () => latestRef.current.updatePrefs(() => prevPlan),
          });
          continue;
        }

        if (call.tool === 'update_display_name') {
          if (!snap.member) {
            records.push({
              call,
              status: 'denied',
              message: 'Sign in on Profile to save a display name.',
            });
            continue;
          }
          const prevName = snap.member.preferences.displayName;
          const result = await snap.saveDisplayName(call.displayName);
          records.push({
            call,
            status: result.ok ? 'applied' : 'denied',
            message: result.ok
              ? `Saved display name: ${call.displayName}`
              : result.error?.message || 'Could not update display name.',
            undo: result.ok ? () => void latestRef.current.saveDisplayName(prevName) : undefined,
          });
          continue;
        }

        if (call.tool === 'report_server_flag') {
          records.push({
            call,
            status: 'info',
            message: `${call.envVar} is currently ${call.currentState.toUpperCase()} — server-controlled.`,
          });
        }
      }
      return records;
    }

    async function run() {
      const tracks = snap.member?.preferences.paths.map((p) => describePath(p)) ?? [];
      const hasSchoolTrack =
        snap.member?.preferences.paths.some((p) => {
          const flagsForPath = pathFlags(p);
          return (
            flagsForPath.gated ||
            p.role === 'parent_guardian' ||
            p.steps.some((step) => /^(student_school|board_|class_\d+|school_)/i.test(step))
          );
        }) ?? false;

      let roomsSummary: SmritiPlatformContext['roomsSummary'] | undefined;
      if (snap.flags.rooms && snap.member) {
        try {
          const res = await fetch('/api/rooms', { cache: 'no-store', signal: controller.signal });
          if (res.ok) {
            const data = (await res.json()) as {
              rooms?: Array<{ title?: string; joined?: boolean; eligible?: boolean }>;
            };
            const list = data.rooms ?? [];
            roomsSummary = {
              joinedCount: list.filter((r) => r.joined).length,
              availableCount: list.filter((r) => r.eligible && !r.joined).length,
              sampleTitles: list
                .map((r) => r.title ?? '')
                .filter(Boolean)
                .slice(0, 6),
            };
          }
        } catch {
          /* Rooms summary is optional enrichment. */
        }
      }

      const context: SmritiPlatformContext = {
        signedIn: Boolean(snap.member),
        ...(snap.member?.preferences.displayName
          ? { displayName: snap.member.preferences.displayName.slice(0, 80) }
          : {}),
        language: snap.language,
        tracks: tracks.slice(0, 6),
        hasSchoolTrack,
        documentCount: snap.entries.length,
        documents: snap.entries.slice(0, 25).map((e) => ({
          id: e.id,
          title: e.title.slice(0, 160),
          kind: e.kind,
        })),
        currentPath: snap.path,
        appearance: snap.appearance,
        studyPlan: {
          examDate: snap.planPrefs.examDate,
          hoursPerDay: snap.planPrefs.hoursPerDay,
          examTomorrow: snap.planPrefs.examTomorrow,
          daysLeft: rawDaysBetweenIso(snap.todayIso, snap.planPrefs.examDate),
        },
        ...(roomsSummary ? { roomsSummary } : {}),
      };

      let result: SmritiPlatformResponse | null = null;
      if (snap.aiEnabled) {
        try {
          const res = await fetch('/api/smriti/platform', {
            method: 'POST',
            credentials: snap.member ? 'same-origin' : 'omit',
            headers: {
              'Content-Type': 'application/json',
              'x-pustakflow': '1',
              ...(snap.member ? { 'x-smriti-account': snap.member.account } : {}),
            },
            signal: controller.signal,
            body: JSON.stringify({ question, language: snap.language, context }),
          });
          if (res.ok) {
            result = (await res.json()) as SmritiPlatformResponse;
          }
        } catch {
          /* Fall back seamlessly to local deterministic platform assistant. */
        }
      }

      if (!result) {
        result = answerPlatformLocally(question, context, snap.flags);
      }

      if (!live) return;
      const docIds = new Set(context.documents.map((d) => d.id));
      const execs = await executeTools(result.toolCalls, docIds);
      if (!live) return;
      setResponse(result);
      setExecutions(execs);
      setLoading(false);
    }

    void run();
    return () => {
      live = false;
      controller.abort();
    };
  }, [runKey, question]);

  if (loading) {
    return (
      <p className={s.notice} role="status">
        Checking live platform status &amp; tools…
      </p>
    );
  }

  if (!response) return null;

  const statusChips: FeatureStatusSummary[] = (
    response.features.length ? response.features : resolveFeatureStatuses(flags)
  ).filter((f) => SUMMARY_FEATURE_IDS.has(f.id));

  return (
    <section className={s.agenda} aria-label="Platform assistant">
      <p className={s.kicker}>
        Platform &amp; tools · {response.source === 'ai' ? 'Live AI' : 'Instant local'}
      </p>
      <p lang={language} dir="auto">
        {response.answer}
      </p>

      {executions.length > 0 && (
        <div className={s.toolList}>
          {executions.map((item, idx) => {
            if (item.call.tool === 'navigate') {
              return (
                <Link
                  key={idx}
                  href={item.call.route}
                  onClick={close}
                  className={s.toolBtn}
                >
                  <ArrowUpRight size={15} />
                  <span>{item.call.label}</span>
                  <small>{item.call.route}</small>
                </Link>
              );
            }
            if (item.call.tool === 'report_server_flag') {
              return (
                <div key={idx} className={s.toolCard} role="note">
                  <div className={s.toolRow}>
                    <ShieldAlert size={15} />
                    <strong>{item.call.envVar}</strong>
                    <span className={s.chipOff}>{item.call.currentState.toUpperCase()}</span>
                  </div>
                  <small>{item.call.explanation}</small>
                </div>
              );
            }
            return (
              <div key={idx} className={s.toolCard}>
                <div className={s.toolRow}>
                  {item.status === 'applied' ? (
                    <Check size={15} />
                  ) : item.status === 'denied' ? (
                    <Info size={15} />
                  ) : (
                    <SlidersHorizontal size={15} />
                  )}
                  <span>{undone[idx] ? 'Reverted change' : item.message}</span>
                  {item.undo && !undone[idx] && (
                    <button
                      type="button"
                      className={s.undoBtn}
                      onClick={() => {
                        item.undo?.();
                        setUndone((prev) => ({ ...prev, [idx]: true }));
                      }}
                    >
                      <RotateCcw size={13} /> Undo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className={s.statusBlock}>
        <p className={s.kicker}>Live feature status</p>
        <div className={s.statusChips}>
          {statusChips.map((f) => (
            <span
              key={f.id}
              className={`${s.chip} ${f.status === 'on' ? s.chipOn : s.chipOff}`}
              title={f.statusLabel}
            >
              {f.name.replace(' (Group Chat)', '').replace(' (K–12)', '')}:{' '}
              {f.status.toUpperCase()}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
