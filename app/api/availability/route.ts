import { available, model, maxBytes, reply } from '@/lib/server/sarvam';
export function GET() {
  return reply({ model, maxBytes, error: available() });
}
