import { available, isHosted, maxBytes, model, reply } from '@/lib/server/sarvam';
export function GET() {
  return reply({ model, maxBytes, hosted: isHosted(), error: available() });
}
