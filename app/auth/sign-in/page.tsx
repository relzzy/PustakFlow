import { AuthEntry } from '@/components/auth/auth-entry';

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  return <AuthEntry nextParam={params.next} errorParam={params.error} />;
}
