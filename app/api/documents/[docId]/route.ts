import { handleDeleteDocument, handleGetDocument } from '@/lib/server/documents';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ docId: string }> },
) {
  const { docId } = await context.params;
  return handleGetDocument(request, docId);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ docId: string }> },
) {
  const { docId } = await context.params;
  return handleDeleteDocument(docId);
}
