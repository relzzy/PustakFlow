'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, BookOpen, WifiOff } from 'lucide-react';
import { pageCopy, usePageLocale } from '@/lib/interface-copy/page-copy';
import { validateAlias } from '@/lib/rooms-view';
import { SmallArt } from '../artwork';
import { EmptyState } from '../paper';
import { CasualChat } from './casual-chat';
import { RoomListSidebar, RoomPreviewJoinPanel } from './room-list';
import { ROOMS_VIEW_STYLES } from './styles';
import { ThreadPanel } from './thread-panel';
import type { RoomConnectionState, RoomsProps } from './types';

function connectionLabel(state: RoomConnectionState, locale = 'en'): string {
  if (state === 'reconnecting') return pageCopy('rooms.reconnecting', locale);
  if (state === 'offline') return pageCopy('rooms.offline', locale);
  return pageCopy('rooms.online', locale);
}

export function RoomsNotOpenState() {
  const locale = usePageLocale();
  return (
    <EmptyState title={pageCopy('rooms.title', locale)} rooms>
      {pageCopy('rooms.notOpenBody', locale)}{' '}
      <Link href="/profile">{pageCopy('rooms.choosePathProfile', locale)}</Link>
    </EmptyState>
  );
}

function RoomsWorkspace(props: RoomsProps & { locale?: string }) {
  const hookLocale = usePageLocale();
  const locale = props.locale ?? hookLocale;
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
        locale={locale}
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
            {pageCopy('rooms.title', locale)}
          </h1>
          <p className="pf-rooms-subtitle">
            {headerSubtitle
              ? assignedMode && headerSubtitle === 'Assigned from your track'
                ? pageCopy('rooms.assignedSubtitle', locale)
                : headerSubtitle
              : assignedMode
                ? pageCopy('rooms.assignedSubtitle', locale)
                : pageCopy('rooms.subtitle', locale)}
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
              {pageCopy('rooms.changeTrackProfile', locale)} →
            </a>
          )}
        </div>

        {connectionState !== 'online' && (
          <span
            className="pf-rooms-conn-pill"
            data-state={connectionState}
            aria-label={connectionLabel(connectionState, locale)}
          >
            <WifiOff size={15} aria-hidden="true" />
            {connectionLabel(connectionState, locale)}
          </span>
        )}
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
        <section className="pf-rooms-empty-card" aria-label={pageCopy('rooms.noRoomsTitle', locale)}>
          <SmallArt rooms />
          <h2>{pageCopy('rooms.noRoomsTitle', locale)}</h2>
          <p>{pageCopy('rooms.noRoomsBody', locale)}</p>
          <a className="pf-rooms-btn" data-variant="outline" href={localLibraryHref}>
            <BookOpen size={17} aria-hidden="true" />
            {pageCopy('common.backToLibrary', locale)}
          </a>
        </section>
      ) : assignedMode && selectedRoom ? (
        <div className="pf-rooms-main">
          {!selectedRoom.joined ? (
            <section className="pf-rooms-empty-card" aria-label={selectedRoom.title}>
              <SmallArt rooms />
              <h2 dir="auto">{selectedRoom.title}</h2>
              <p>{statusMessage ?? pageCopy('rooms.settingUp', locale)}</p>
              {changeTrackHref && (
                <a className="pf-rooms-btn" data-variant="outline" href={changeTrackHref}>
                  {pageCopy('rooms.changeTrackProfile', locale)}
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
                <span>{pageCopy('rooms.noneEligibleBanner', locale)}</span>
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
export function RoomsView(props: RoomsProps & { locale?: string }) {
  const accountScopeKey = `${props.scopeKey ?? ''}\u0000${props.accountAlias ?? ''}`;
  return <RoomsWorkspace key={accountScopeKey} {...props} />;
}
