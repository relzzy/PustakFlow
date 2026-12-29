import { handleListDocuments, handlePostDocuments } from '@/lib/server/documents';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return handleListDocuments();
}

export async function POST(request: Request) {
  return handlePostDocuments(request);
}
