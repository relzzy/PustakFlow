import Link from 'next/link';
import { EmptyState } from '@/components/paper';
import { RoomsPilotHost } from '@/components/integration/rooms-pilot-host';
import { isRoomsPilotEnabled } from '@/lib/integration/rooms-pilot';

export const dynamic = 'force-dynamic';

export default function Rooms() {
  if (!isRoomsPilotEnabled()) {
    return (
      <EmptyState title="Rooms" rooms>
        Study rooms aren’t open right now. Once they open, you’ll be matched with a group chat for
        your learning track where you can ask doubts and share notes.{' '}
        <Link href="/profile">Choose your learning path in Profile</Link> so your room is ready.
      </EmptyState>
    );
  }
  return <RoomsPilotHost />;
}
