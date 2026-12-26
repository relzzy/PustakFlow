import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { safeNextPath } from '@/lib/auth/scope';

function redirectNoStore(url: URL) {
  const response = NextResponse.redirect(url);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const next = safeNextPath(request.nextUrl.searchParams.get('next'), '/');
  const oauthError = request.nextUrl.searchParams.get('error');
  const code = request.nextUrl.searchParams.get('code');

  if (oauthError) {
    const dest = new URL('/auth', origin);
    dest.searchParams.set('error', oauthError === 'access_denied' ? 'canceled' : 'oauth');
    if (next !== '/') dest.searchParams.set('next', next);
    return redirectNoStore(dest);
  }

  if (!code) {
    const dest = new URL('/auth', origin);
    dest.searchParams.set('error', 'missing-code');
    if (next !== '/') dest.searchParams.set('next', next);
    return redirectNoStore(dest);
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    const dest = new URL('/auth', origin);
    dest.searchParams.set('error', 'unconfigured');
    return redirectNoStore(dest);
  }

  try {
    const { error: exchangeError } = await client.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      const dest = new URL('/auth', origin);
      dest.searchParams.set('error', 'oauth');
      if (next !== '/') dest.searchParams.set('next', next);
      return redirectNoStore(dest);
    }

    const { data, error: userError } = await client.auth.getUser();
    if (userError || !data.user) {
      const dest = new URL('/auth', origin);
      dest.searchParams.set('error', 'expired');
      return redirectNoStore(dest);
    }

    return redirectNoStore(new URL(next, origin));
  } catch {
    const dest = new URL('/auth', origin);
    dest.searchParams.set('error', 'oauth');
    if (next !== '/') dest.searchParams.set('next', next);
    return redirectNoStore(dest);
  }
}
