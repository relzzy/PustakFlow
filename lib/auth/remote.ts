import type { SupabaseClient } from '@supabase/supabase-js';
import {
  emptyPreferences,
  normalizeDisplayName,
  normalizeLanguage,
  normalizePaths,
  normalizeTourCheckpoint,
} from './scope';
import type {
  AccountPreferences,
  LearningPath,
  StoredLearningPath,
  SupportedLanguage,
  TourCheckpoint,
} from './types';

export interface AccountDataAdapter {
  load(userId: string): Promise<AccountPreferences>;
  saveDisplayName(userId: string, displayName: string): Promise<string>;
  saveLanguage(userId: string, language: SupportedLanguage): Promise<SupportedLanguage>;
  replacePaths(userId: string, paths: LearningPath[]): Promise<StoredLearningPath[]>;
  saveTour(userId: string, checkpoint: TourCheckpoint): Promise<TourCheckpoint>;
}

/**
 * Supabase-backed adapter strictly scoped to the verified authenticated user ID.
 * Owner-only Postgres RLS independently enforces auth.uid() = user_id.
 */
export function createSupabaseAccountAdapter(client: SupabaseClient): AccountDataAdapter {
  return {
    async load(userId) {
      const [profileRes, prefsRes, pathsRes, tourRes] = await Promise.all([
        client.from('profiles').select('display_name').eq('user_id', userId).maybeSingle(),
        client.from('user_preferences').select('language').eq('user_id', userId).maybeSingle(),
        client
          .from('learning_paths')
          .select('id, role, steps, position')
          .eq('user_id', userId)
          .order('position', { ascending: true }),
        client
          .from('tour_progress')
          .select('version, step, status')
          .eq('user_id', userId)
          .order('version', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const firstError = profileRes.error || prefsRes.error || pathsRes.error || tourRes.error;
      if (firstError) throw firstError;

      const base = emptyPreferences();
      return {
        displayName: normalizeDisplayName(profileRes.data?.display_name ?? base.displayName),
        language: normalizeLanguage(prefsRes.data?.language ?? base.language),
        paths: normalizePaths(
          (pathsRes.data ?? []).map((row, idx) => ({
            id: String(row.id),
            role: String(row.role),
            steps: Array.isArray(row.steps) ? row.steps.map(String) : [],
            position: typeof row.position === 'number' ? row.position : idx,
          })),
        ),
        tutorial: normalizeTourCheckpoint(tourRes.data),
      };
    },

    async saveDisplayName(userId, displayName) {
      const clean = normalizeDisplayName(displayName);
      const { error } = await client
        .from('profiles')
        .upsert({ user_id: userId, display_name: clean }, { onConflict: 'user_id' });
      if (error) throw error;
      return clean;
    },

    async saveLanguage(userId, language) {
      const clean = normalizeLanguage(language);
      const { error } = await client
        .from('user_preferences')
        .upsert({ user_id: userId, language: clean }, { onConflict: 'user_id' });
      if (error) throw error;
      return clean;
    },

    async replacePaths(userId, paths) {
      const normalized = normalizePaths(
        paths.map((item, position) => ({
          id: '',
          role: item.role,
          steps: item.steps,
          position,
        })),
      );
      const { error: deleteError } = await client
        .from('learning_paths')
        .delete()
        .eq('user_id', userId);
      if (deleteError) throw deleteError;

      if (normalized.length === 0) return [];

      const { data, error: insertError } = await client
        .from('learning_paths')
        .insert(
          normalized.map((p, index) => ({
            user_id: userId,
            role: p.role,
            steps: p.steps,
            position: index,
          })),
        )
        .select('id, role, steps, position')
        .order('position', { ascending: true });

      if (insertError) throw insertError;
      return normalizePaths(
        (data ?? []).map((row, idx) => ({
          id: String(row.id),
          role: String(row.role),
          steps: Array.isArray(row.steps) ? row.steps.map(String) : [],
          position: typeof row.position === 'number' ? row.position : idx,
        })),
      );
    },

    async saveTour(userId, checkpoint) {
      const clean = normalizeTourCheckpoint(checkpoint);
      if (!clean) throw new Error('Invalid tutorial checkpoint.');
      const { error } = await client.from('tour_progress').upsert(
        {
          user_id: userId,
          version: clean.version,
          step: clean.step,
          status: clean.status,
        },
        { onConflict: 'user_id,version' },
      );
      if (error) throw error;
      return clean;
    },
  };
}
