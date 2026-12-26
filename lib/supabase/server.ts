import 'server-only';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { getSupabaseConfig } from './config';

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const config = getSupabaseConfig();
  if (!config) return null;

  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate cookies directly; proxy.ts handles refresh.
        }
      },
    },
  });
}

/**
 * Always validates the session against Supabase Auth rather than trusting raw
 * cookie payloads from getSession().
 */
export async function getVerifiedServerUser(): Promise<{
  configured: boolean;
  user: User | null;
  error: 'expired' | 'unavailable' | null;
}> {
  const client = await createSupabaseServerClient();
  if (!client) return { configured: false, user: null, error: null };

  try {
    const { data, error } = await client.auth.getUser();
    if (error) {
      const code = error.status ?? 0;
      return {
        configured: true,
        user: null,
        error: code === 401 || code === 403 ? 'expired' : 'unavailable',
      };
    }
    return { configured: true, user: data.user ?? null, error: null };
  } catch {
    return { configured: true, user: null, error: 'unavailable' };
  }
}
