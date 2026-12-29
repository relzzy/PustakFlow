import { RoomsNotOpenState as RoomsEmptyState } from '@/components/rooms-view/rooms-view';
import { RoomsPilotHost } from '@/components/integration/rooms-pilot-host';
import { isRoomsPilotEnabled } from '@/lib/integration/rooms-pilot';

export const dynamic = 'force-dynamic';

export default function Rooms() {
  if (!isRoomsPilotEnabled()) {
    return <RoomsEmptyState />;
  }
  return <RoomsPilotHost />;
}
