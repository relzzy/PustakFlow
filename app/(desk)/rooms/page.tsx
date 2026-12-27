import { EmptyState } from '@/components/paper';
import { RoomsPilotHost } from '@/components/integration/rooms-pilot-host';
import { isRoomsPilotEnabled } from '@/lib/integration/rooms-pilot';

export default function Rooms() {
  if (!isRoomsPilotEnabled()) {
    return (
      <EmptyState title="Rooms" rooms>
        <strong>Group chat is in preview.</strong> Your learning path helps you find people
        studying similar subjects. Members can discuss questions and share images or PDFs.
        Joining is optional. Live chat is currently closed, and your library stays private.
      </EmptyState>
    );
  }
  return <RoomsPilotHost />;
}
