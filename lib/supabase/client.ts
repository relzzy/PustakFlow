'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

let browserClient: SupabaseClient | null = null;

/**
 * Returns a memoized browser Supabase client, or null when Supabase env vars
 * are unset so guest-only local reading remains usable.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const config = getSupabaseConfig();
  if (!config) return null;
  if (!browserClient) {
    browserClient = createBrowserClient(config.url, config.key);
  }
  return browserClient;
}

export function resetSupabaseBrowserClientForTests() {
  browserClient = null;
}
