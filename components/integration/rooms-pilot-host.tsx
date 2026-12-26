'use client';

import { useCallback, useMemo, useState } from 'react';
import { RoomDirectory, type EligibleRoomSummary, type RoomFilters } from '@/components/room-directory';
import { RoomsView, type RoomSummary } from '@/components/rooms-view';
import { RoomShare, type RoomShareDestination, type RoomSharePayload } from '@/components/room-share';
import {
  ModerationView,
  type ModerationAccessState,
  type ModerationActionIntent,
  type ModerationCase,
} from '@/components/room-moderation';
import { useAccount, usePrivatePreferences } from '@/lib/auth';
import {
  ROOMS_PILOT_DECISION,
  applyPilotRoomEvent,
  createInitialPilotSnapshot,
  createLocalReplyBookmarkStore,
  resolvePilotModerationCapabilities,
  verifyOutboundSharePayload,
} from '@/lib/integration/rooms-pilot';

type RoomsPilotHostProps = {
  initialRooms?: readonly EligibleRoomSummary[];
  initialCases?: readonly ModerationCase[];
  isModerator?: boolean;
};

export function RoomsPilotHost({
  initialRooms = [],
  initialCases = [],
  isModerator = false,
}: RoomsPilotHostProps) {
  const { scope } = useAccount();
  const { preferences } = usePrivatePreferences();
  const [filters, setFilters] = useState<RoomFilters>({});
  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(undefined);
  const [snapshot, setSnapshot] = useState(() => createInitialPilotSnapshot(scope));
  const [shareOpen, setShareOpen] = useState(false);
  const [shareQuestion, setShareQuestion] = useState('');
  const [shareStep, setShareStep] = useState<'compose' | 'preview'>('compose');
  const [shareConfirmed, setShareConfirmed] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | undefined>(undefined);
  const [selectedCaseId, setSelectedCaseId] = useState<string | undefined>(undefined);
  const [statusMessage, setStatusMessage] = useState<string | undefined>(undefined);
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);

  // Reset pilot state immediately if the account scope switches.
  if (snapshot.accountScopeId !== scope) {
    setSnapshot(
      applyPilotRoomEvent(snapshot, {
        type: 'session_changed',
        accountScopeId: scope,
      }),
    );
    setActiveRoomId(undefined);
    setShareOpen(false);
    setShareQuestion('');
    setShareConfirmed(false);
  }

  const bookmarkStore = useMemo(() => createLocalReplyBookmarkStore(scope), [scope]);

  const roomSummaries = useMemo<RoomSummary[]>(
    () =>
      initialRooms.map((r) => ({
        roomId: r.roomId,
        title: r.title,
        subject: r.subject,
        topicSummary: r.topicSummary ?? 'Invite-only verified adult circle.',
        rules: [
          'Cite concepts without sharing private files, emails, or external links.',
          'Peer replies are discussion, not checked book evidence.',
        ],
        eligibilityLabel: r.eligibilityLabel ?? 'Verified adult invite-only',
        eligible: r.eligible,
        joined: Boolean(r.joined),
        accessState: r.accessState ?? (r.eligible ? 'available' : 'inaccessible'),
      })),
    [initialRooms],
  );

  const shareDestinations = useMemo<RoomShareDestination[]>(
    () =>
      roomSummaries.map((r) => ({
        roomId: r.roomId,
        label: r.title,
        eligibilityLabel: r.eligibilityLabel,
        eligible: r.eligible,
        joined: r.joined,
        accessState: r.accessState,
        allowQuotes: true,
      })),
    [roomSummaries],
  );

  const activeMessages = useMemo(() => {
    if (!activeRoomId) return [];
    const room = snapshot.rooms[activeRoomId];
    if (!room) return [];
    return Object.values(room.messagesById).map((m) => ({
      roomId: m.roomId,
      messageId: m.messageId,
      clientSendId: m.clientSendId ?? m.messageId,
      authorId: m.authorId,
      alias: m.alias,
      body: m.body ?? '',
      serverTimestamp: m.serverTimestamp,
      replyToId: m.replyToId,
      status: 'sent' as const,
      deleted: m.deleted,
    }));
  }, [activeRoomId, snapshot]);

  const handleShareSubmit = useCallback(
    async (payload: RoomSharePayload) => {
      const checked = verifyOutboundSharePayload(payload);
      if (!checked.ok) {
        setErrorMessage(checked.reason);
        return;
      }
      setErrorMessage(undefined);
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(checked.payload.roomId)}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            body: checked.payload.approvedExcerpt
              ? `${checked.payload.question}\n\n> ${checked.payload.approvedExcerpt}`
              : checked.payload.question,
            clientSendId: checked.payload.clientSendId,
            ...(checked.payload.parentId ? { replyToId: checked.payload.parentId } : {}),
          }),
        });
        if (!res.ok) {
          setErrorMessage('Could not share question with the room. Verify membership and try again.');
          return;
        }
        setShareStatus('Shared with room.');
        setShareOpen(false);
        setShareQuestion('');
        setShareConfirmed(false);
      } catch {
        setErrorMessage('Offline or network error while sharing. Your send ID is preserved.');
      }
    },
    [],
  );

  const handleModerationAction = useCallback(async (intent: ModerationActionIntent) => {
    setErrorMessage(undefined);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(intent.roomId)}/moderation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(intent),
      });
      if (!res.ok) {
        setErrorMessage('Moderation action rejected by server authorization.');
        return;
      }
      setStatusMessage(`Moderation action recorded (${intent.action}).`);
    } catch {
      setErrorMessage('Could not reach moderation endpoint.');
    }
  }, []);

  const moderationAccess: ModerationAccessState = isModerator ? 'authorized' : 'unauthorized';
  const moderationCaps = resolvePilotModerationCapabilities(isModerator);

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      <aside
        role="note"
        style={{
          background: 'var(--recess)',
          border: '1px solid var(--clay)',
          borderRadius: '12px',
          padding: '0.85rem 1rem',
          fontSize: '0.85rem',
        }}
      >
        <strong>Pilot decision: {ROOMS_PILOT_DECISION.decision}</strong> — {ROOMS_PILOT_DECISION.cohortPolicy}.
        {' '}Local reading remains independent of this flag.
      </aside>

      <RoomDirectory
        rooms={initialRooms}
        paths={preferences.paths.map(({ role, steps }) => ({ role, steps }))}
        filters={filters}
        onFiltersChange={setFilters}
        onSelectRoom={(roomId) => {
          setActiveRoomId(roomId);
          setStatusMessage(`Selected room ${roomId}.`);
        }}
        onInterest={(intent) => {
          setStatusMessage(`Noted opt-in interest for ${intent.label}.`);
        }}
      />

      <RoomsView
        scopeKey={scope}
        rooms={roomSummaries}
        activeRoomId={activeRoomId}
        messages={activeMessages}
        connectionState={snapshot.connection}
        statusMessage={statusMessage ?? shareStatus}
        errorMessage={errorMessage}
        onSelectRoom={setActiveRoomId}
        onJoin={(intent) => {
          setStatusMessage(`Join request prepared for ${intent.roomId}.`);
        }}
        onSend={(intent) => {
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'send_optimistic',
              roomId: intent.roomId,
              clientSendId: intent.clientSendId,
              authorId: scope,
              alias: 'Reader',
              body: intent.body,
              createdAt: new Date().toISOString(),
              replyToId: intent.replyToId,
            }),
          );
        }}
        onRetry={(intent) => {
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'send_retry',
              roomId: intent.roomId,
              clientSendId: intent.clientSendId,
            }),
          );
        }}
        onFetchOlder={(roomId) => {
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'older_history_requested',
              roomId,
            }),
          );
        }}
        onAcknowledge={(intent) => {
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'read_cursor_updated',
              roomId: intent.roomId,
              cursor: intent.cursor,
            }),
          );
        }}
        onFollow={(roomId, following) => {
          setStatusMessage(`${following ? 'Following' : 'Unfollowed'} ${roomId}.`);
        }}
        onMute={(roomId, muted) => {
          setStatusMessage(`${muted ? 'Muted' : 'Unmuted'} ${roomId}.`);
        }}
        onLeave={(roomId) => {
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'room_access_updated',
              roomId,
              access: 'left',
            }),
          );
          setActiveRoomId(undefined);
        }}
        onBlock={(_roomId, authorId) => {
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'member_blocked',
              authorId,
            }),
          );
        }}
        onReport={(intent) => {
          setStatusMessage(`Report submitted for ${intent.roomId}.`);
        }}
      />

      {shareOpen && (
        <RoomShare
          destinations={shareDestinations}
          selectedRoomId={activeRoomId ?? null}
          question={shareQuestion}
          clientSendId="pilot-share-draft"
          includeQuote={false}
          quotePermissionGranted={false}
          step={shareStep}
          previewConfirmed={shareConfirmed}
          connectionState={snapshot.connection}
          onSelectDestination={setActiveRoomId}
          onQuestionChange={setShareQuestion}
          onToggleIncludeQuote={() => {}}
          onToggleQuotePermission={() => {}}
          onRefreshPreview={() => setShareConfirmed(false)}
          onConfirmPreview={setShareConfirmed}
          onStepChange={setShareStep}
          onSubmit={(payload) => {
            void handleShareSubmit(payload);
          }}
          onCancel={() => {
            setShareOpen(false);
            setShareConfirmed(false);
          }}
          onBookmarkReply={(reply) => {
            bookmarkStore.toggle(reply);
            setStatusMessage('Updated private local reply bookmark.');
          }}
        />
      )}

      {isModerator && (
        <ModerationView
          scopeKey={scope}
          access={moderationAccess}
          capabilities={moderationCaps}
          cases={initialCases}
          selectedCaseId={selectedCaseId}
          onSelectCase={setSelectedCaseId}
          onAction={(intent) => {
            void handleModerationAction(intent);
          }}
        />
      )}
    </div>
  );
}
