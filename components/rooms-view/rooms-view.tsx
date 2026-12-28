'use client';

import { useState } from 'react';
import { AlertCircle, BookOpen, Wifi, WifiOff } from 'lucide-react';
import { validateAlias } from '@/lib/rooms-view';
import { SmallArt } from '../artwork';
import { CasualChat } from './casual-chat';
import { RoomListSidebar, RoomPreviewJoinPanel } from './room-list';
import { ROOMS_VIEW_STYLES } from './styles';
import { ThreadPanel } from './thread-panel';
import type { RoomConnectionState, RoomsProps } from './types';

function connectionLabel(state: RoomConnectionState): string {
  if (state === 'reconnecting') return 'Reconnecting…';
  if (state === 'offline') return 'Offline';
  return 'Live';
}

function RoomsWorkspace(props: RoomsProps) {
  const {
    accountAlias,
    rooms,
    activeRoomId,
    messages,
    memberState,
    connectionState,
    now,
    localLibraryHref = '/',
    statusMessage,
    errorMessage,
    busy,
    createClientSendId,
    pendingAttachments,
    uploadError,
    assignedMode = false,
    headerSubtitle,
    changeTrackHref,
    onUploadAttachment,
    onRemovePendingAttachment,
    onSelectRoom,
    onJoin,
    onSend,
    onRetry,
    onFetchOlder,
    onAcknowledge,
    onFollow,
    onMute,
    onLeave,
    onBlock,
    onReport,
  } = props;

  const [localAnnouncement, setLocalAnnouncement] = useState('');

  const hasJoinedAny = rooms.some((room) => room.joined);
  const selectedRoom =
    rooms.find((room) => room.roomId === activeRoomId) ??
    rooms.find((room) => room.joined) ??
    rooms[0];

  const hasEligibleRooms = rooms.some((room) => room.eligible || room.joined);
  const validatedAccountAlias = accountAlias ? validateAlias(accountAlias) : undefined;
  const initialJoinAlias = validatedAccountAlias?.ok ? validatedAccountAlias.value : undefined;
  const effectiveMemberState =
    memberState && selectedRoom && memberState.roomId === selectedRoom.roomId
      ? memberState
      : undefined;

  const liveNotice = errorMessage || statusMessage || localAnnouncement;
  const roomResetKey = selectedRoom?.roomId ?? 'none';

  if (assignedMode && selectedRoom && selectedRoom.joined) {
    return (
      <CasualChat
        room={selectedRoom}
        messages={messages}
        memberState={effectiveMemberState}
        connectionState={connectionState}
        busy={busy}
        createClientSendId={createClientSendId}
        pendingAttachments={pendingAttachments}
        uploadError={uploadError}
        changeTrackHref={changeTrackHref}
        statusMessage={statusMessage}
        errorMessage={errorMessage}
        onUploadAttachment={onUploadAttachment}
        onRemovePendingAttachment={onRemovePendingAttachment}
        onSend={onSend}
        onRetry={onRetry}
        onFetchOlder={onFetchOlder}
        onMute={onMute}
        onReport={onReport}
      />
    );
  }

  return (
    <div className="pf-rooms">
      <style>{ROOMS_VIEW_STYLES}</style>

      <div className="pf-rooms-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveNotice}
      </div>

      <header className="pf-rooms-header">
        <div className="pf-rooms-title-wrap">
          <h1 className="pf-rooms-title">
            <svg aria-hidden="true" viewBox="0 0 22 32" width="22" height="32">
              <path d="M0 4Q0 1 4 1H21V27L13 22 5 27V5H0Z" fill="currentColor" />
              <path d="M0 5Q0 1 3 1T6 5" fill="var(--ink)" opacity=".42" />
            </svg>
            Rooms
          </h1>
          <p className="pf-rooms-subtitle">
            {headerSubtitle ?? 'Read and discuss shared passages under a separate room alias.'}
          </p>
          {changeTrackHref && (
            <a
              href={changeTrackHref}
              style={{
                display: 'inline-block',
                marginTop: '0.35rem',
                fontSize: '0.84rem',
                fontWeight: 600,
                color: 'var(--primary)',
                textDecoration: 'none',
              }}
            >
              Change track in Profile →
            </a>
          )}
        </div>

        <span
          className="pf-rooms-conn-pill"
          data-state={connectionState}
          aria-label={`Connection status: ${connectionLabel(connectionState)}`}
        >
          {connectionState === 'online' ? (
            <Wifi size={15} aria-hidden="true" />
          ) : (
            <WifiOff size={15} aria-hidden="true" />
          )}
          {connectionLabel(connectionState)}
        </span>
      </header>

      {errorMessage && (
        <div className="pf-rooms-banner" data-tone="danger" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span dir="auto">{errorMessage}</span>
        </div>
      )}

      {statusMessage && !errorMessage && (
        <div className="pf-rooms-banner" data-tone="info">
          <AlertCircle size={18} aria-hidden="true" />
          <span dir="auto">{statusMessage}</span>
        </div>
      )}

      {rooms.length === 0 || (!hasEligibleRooms && !selectedRoom) ? (
        <section className="pf-rooms-empty-card" aria-label="No eligible rooms">
          <SmallArt rooms />
          <h2>No study rooms available yet</h2>
          <p>
            There are no eligible study rooms for this account right now. Your local reading
            Library remains private and ready offline whenever you want to keep studying.
          </p>
          <a className="pf-rooms-btn" data-variant="outline" href={localLibraryHref}>
            <BookOpen size={17} aria-hidden="true" />
            Back to Library
          </a>
        </section>
      ) : assignedMode && selectedRoom ? (
        <div className="pf-rooms-main">
          {!selectedRoom.joined ? (
            <section className="pf-rooms-empty-card" aria-label="Assigned room status">
              <SmallArt rooms />
              <h2 dir="auto">{selectedRoom.title}</h2>
              <p>{statusMessage ?? 'Setting up your assigned course room…'}</p>
              {changeTrackHref && (
                <a className="pf-rooms-btn" data-variant="outline" href={changeTrackHref}>
                  Change track in Profile
                </a>
              )}
            </section>
          ) : (
            <ThreadPanel
              key={roomResetKey}
              room={selectedRoom}
              messages={messages}
              memberState={effectiveMemberState}
              connectionState={connectionState}
              now={now}
              busy={busy}
              createClientSendId={createClientSendId}
              pendingAttachments={pendingAttachments}
              uploadError={uploadError}
              onUploadAttachment={onUploadAttachment}
              onRemovePendingAttachment={onRemovePendingAttachment}
              onSend={onSend}
              onRetry={onRetry}
              onFetchOlder={onFetchOlder}
              onAcknowledge={onAcknowledge}
              onFollow={onFollow}
              onMute={onMute}
              onLeave={onLeave}
              onBlock={onBlock}
              onReport={onReport}
              onAnnounce={setLocalAnnouncement}
            />
          )}
        </div>
      ) : (
        <div className="pf-rooms-shell">
          <RoomListSidebar
            rooms={rooms}
            selectedRoomId={selectedRoom?.roomId}
            hasJoinedAny={hasJoinedAny}
            onSelectRoom={onSelectRoom}
          />

          <div className="pf-rooms-main">
            {!hasEligibleRooms && (
              <div className="pf-rooms-banner" data-tone="warn">
                <AlertCircle size={18} aria-hidden="true" />
                <span>
                  None of the listed rooms are currently eligible for your account. You can read
                  their descriptions below or return to your local Library.
                </span>
              </div>
            )}

            {selectedRoom && !selectedRoom.joined && (
              <RoomPreviewJoinPanel
                key={roomResetKey}
                room={selectedRoom}
                initialAlias={initialJoinAlias}
                isJoining={busy?.joiningRoomId === selectedRoom.roomId}
                online={connectionState === 'online'}
                localLibraryHref={localLibraryHref}
                onJoin={onJoin}
                onAnnounce={setLocalAnnouncement}
              />
            )}

            {selectedRoom && selectedRoom.joined && (
              <ThreadPanel
                key={roomResetKey}
                room={selectedRoom}
                messages={messages}
                memberState={effectiveMemberState}
                connectionState={connectionState}
                now={now}
                busy={busy}
                createClientSendId={createClientSendId}
                pendingAttachments={pendingAttachments}
                uploadError={uploadError}
                onUploadAttachment={onUploadAttachment}
                onRemovePendingAttachment={onRemovePendingAttachment}
                onSend={onSend}
                onRetry={onRetry}
                onFetchOlder={onFetchOlder}
                onAcknowledge={onAcknowledge}
                onFollow={onFollow}
                onMute={onMute}
                onLeave={onLeave}
                onBlock={onBlock}
                onReport={onReport}
                onAnnounce={setLocalAnnouncement}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Controlled, responsive study-room directory, thread UI, and participant controls.
 * Switching `scopeKey` or `accountAlias` resets all local drafts, replies, confirmations,
 * and report forms so zero prior-account state carries across accounts.
 */
export function RoomsView(props: RoomsProps) {
  const accountScopeKey = `${props.scopeKey ?? ''}\u0000${props.accountAlias ?? ''}`;
  return <RoomsWorkspace key={accountScopeKey} {...props} />;
}
