import Link from 'next/link';
import { EmptyState } from '@/components/paper';
import { RoomsPilotHost } from '@/components/integration/rooms-pilot-host';
import { isRoomsPilotEnabled, ROOMS_PILOT_DECISION } from '@/lib/integration/rooms-pilot';

export const dynamic = 'force-dynamic';

export default function Rooms() {
  if (!isRoomsPilotEnabled()) {
    return (
      <EmptyState title="Rooms" rooms>
        <strong>Live group chat is currently switched off on this server.</strong> Once{' '}
        <code style={{ fontSize: '0.82em', overflowWrap: 'anywhere' }}>
          PUSTAKFLOW_ROOMS_ENABLED=1
        </code>{' '}
        is enabled by the server owner, verified adult members are matched to course-track group
        chats with image and PDF sharing. School tracks stay separated until the separate
        school-cohort gate is approved (pilot: {ROOMS_PILOT_DECISION.decision}).{' '}
        <Link href="/profile">Choose your learning path in Profile</Link> so you are ready when
        Rooms open.
      </EmptyState>
    );
  }
  return <RoomsPilotHost />;
}
