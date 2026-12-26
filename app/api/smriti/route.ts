import { smritiRequest } from '@/lib/server/smriti';

export function POST(request: Request) {
  return smritiRequest(request);
}
