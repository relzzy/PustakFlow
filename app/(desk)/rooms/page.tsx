import { EmptyState } from '@/components/paper';
import { RoomsPilotHost } from '@/components/integration/rooms-pilot-host';
import { isRoomsPilotEnabled } from '@/lib/integration/rooms-pilot';

export default function Rooms() {
  if (!isRoomsPilotEnabled()) {
    return (
      <EmptyState title="Rooms" rooms>
        In a future release, you’ll be able to read and discuss texts together in shared rooms.
      </EmptyState>
    );
  }

  return <RoomsPilotHost />;
}
