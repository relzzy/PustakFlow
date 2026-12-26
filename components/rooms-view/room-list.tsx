'use client';

import { useState, type FormEvent } from 'react';
import { BellOff, BookOpen, Lock, ShieldAlert, Users } from 'lucide-react';
import {
  MAX_ALIAS_LENGTH,
  MAX_INVITE_CODE_LENGTH,
  isRestrictedAccessState,
  isRoomUnread,
  normalizeInviteCode,
  validateAlias,
} from '@/lib/rooms-view';
import type { RoomJoinIntent, RoomSummary } from './types';

function accessLabel(room: RoomSummary): string | undefined {
  if (room.accessState === 'banned') return 'Banned';
  if (room.accessState === 'revoked') return 'Revoked';
  if (room.accessState === 'inaccessible') return 'Unavailable';
  if (room.accessState === 'invite-required' || (room.inviteRequired && !room.joined)) {
    return 'Invite required';
  }
  return undefined;
}

export function RoomListSidebar({
  rooms,
  selectedRoomId,
  hasJoinedAny,
  onSelectRoom,
}: {
  rooms: readonly RoomSummary[];
  selectedRoomId?: string;
  hasJoinedAny: boolean;
  onSelectRoom: (roomId: string) => void;
}) {
  const joinedRooms = rooms.filter((room) => room.joined);
  const discoverRooms = rooms.filter((room) => !room.joined);

  return (
    <aside className="pf-rooms-sidebar" aria-label="Study rooms">
      {!hasJoinedAny && discoverRooms.length > 0 && (
        <section className="pf-rooms-card pf-rooms-guidance" aria-label="Getting started">
          <h3>Join your first study room</h3>
          <p>
            Pick an eligible room to review its topic and rules first. Rooms never auto-join, and
            you always post under a separate room alias — never your legal name or email.
          </p>
        </section>
      )}

      {joinedRooms.length > 0 && (
        <section className="pf-rooms-card" aria-label="Joined rooms">
          <div className="pf-rooms-section-head">
            <h2>Joined rooms</h2>
            <span className="pf-rooms-section-count">{joinedRooms.length}</span>
          </div>
          <ul className="pf-rooms-list">
            {joinedRooms.map((room) => {
              const unread = isRoomUnread(room);
              const active = room.roomId === selectedRoomId;
              const status = accessLabel(room);
              return (
                <li key={room.roomId}>
                  <button
                    type="button"
                    className="pf-rooms-list-btn"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => onSelectRoom(room.roomId)}
                  >
                    <span className="pf-rooms-list-row">
                      <span className="pf-rooms-list-name" dir="auto">
                        {room.title}
                      </span>
                      <span className="pf-rooms-badges">
                        {room.muted && (
                          <span className="pf-rooms-chip" aria-label="Muted">
                            <BellOff size={12} aria-hidden="true" />
                            Muted
                          </span>
                        )}
                        {unread > 0 && (
                          <span className="pf-rooms-unread" aria-label={`${unread} unread`}>
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="pf-rooms-list-meta">
                      {room.subject && <span dir="auto">{room.subject}</span>}
                      {status && (
                        <span className="pf-rooms-chip" data-tone="clay">
                          <ShieldAlert size={12} aria-hidden="true" />
                          {status}
                        </span>
                      )}
                      {typeof room.memberCount === 'number' && (
                        <span>
                          <Users size={12} aria-hidden="true" /> {room.memberCount}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {discoverRooms.length > 0 && (
        <section className="pf-rooms-card" aria-label="Available rooms">
          <div className="pf-rooms-section-head">
            <h2>{hasJoinedAny ? 'More rooms' : 'Eligible & preview rooms'}</h2>
            <span className="pf-rooms-section-count">{discoverRooms.length}</span>
          </div>
          <ul className="pf-rooms-list">
            {discoverRooms.map((room) => {
              const active = room.roomId === selectedRoomId;
              const status = accessLabel(room);
              return (
                <li key={room.roomId}>
                  <button
                    type="button"
                    className="pf-rooms-list-btn"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => onSelectRoom(room.roomId)}
                  >
                    <span className="pf-rooms-list-row">
                      <span className="pf-rooms-list-name" dir="auto">
                        {room.title}
                      </span>
                      {room.inviteRequired && (
                        <span className="pf-rooms-chip">
                          <Lock size={12} aria-hidden="true" />
                          Invite
                        </span>
                      )}
                    </span>
                    <span className="pf-rooms-list-meta">
                      <span dir="auto">{room.eligibilityLabel}</span>
                      {status && status !== 'Invite required' && (
                        <span className="pf-rooms-chip" data-tone="clay">
                          {status}
                        </span>
                      )}
                      {!room.eligible && !status && (
                        <span className="pf-rooms-chip" data-tone="clay">
                          Not eligible
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </aside>
  );
}

export function RoomPreviewJoinPanel({
  room,
  initialAlias,
  isJoining,
  online,
  localLibraryHref,
  onJoin,
  onAnnounce,
}: {
  room: RoomSummary;
  initialAlias?: string;
  isJoining: boolean;
  online: boolean;
  localLibraryHref: string;
  onJoin: (intent: RoomJoinIntent) => void;
  onAnnounce: (message: string) => void;
}) {
  const validatedSuggested = room.suggestedAlias ? validateAlias(room.suggestedAlias) : undefined;
  const safeSuggested = validatedSuggested?.ok ? validatedSuggested.value : '';
  const [alias, setAlias] = useState(initialAlias ?? safeSuggested);
  const [inviteCode, setInviteCode] = useState('');
  const [aliasError, setAliasError] = useState<string | undefined>(undefined);
  const [inviteError, setInviteError] = useState<string | undefined>(undefined);

  const restricted = isRestrictedAccessState(room.accessState);
  const needsInvite = room.inviteRequired === true || room.accessState === 'invite-required';
  const canAttemptJoin = room.eligible && !restricted && online && !isJoining;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (restricted) {
      const msg = 'This room is currently restricted and cannot be joined.';
      setAliasError(msg);
      onAnnounce(msg);
      return;
    }
    if (!room.eligible) {
      const msg = 'You are not eligible to join this room yet.';
      setAliasError(msg);
      onAnnounce(msg);
      return;
    }
    if (!online) {
      const msg = 'Reconnect before joining a room.';
      setAliasError(msg);
      onAnnounce(msg);
      return;
    }
    const aliasCheck = validateAlias(alias);
    if (!aliasCheck.ok) {
      setAliasError(aliasCheck.reason);
      onAnnounce(aliasCheck.reason);
      return;
    }
    setAliasError(undefined);

    const normalizedInvite = normalizeInviteCode(inviteCode);
    if (needsInvite && !normalizedInvite) {
      const msg = 'Enter the invite code for this room.';
      setInviteError(msg);
      onAnnounce(msg);
      return;
    }
    setInviteError(undefined);

    onJoin({
      roomId: room.roomId,
      alias: aliasCheck.value,
      ...(normalizedInvite ? { inviteCode: normalizedInvite } : {}),
    });
  }

  return (
    <section className="pf-rooms-card pf-rooms-preview" aria-label={`Preview ${room.title}`}>
      <div className="pf-rooms-preview-head">
        <div className="pf-rooms-preview-meta">
          {room.subject && (
            <span className="pf-rooms-chip" data-tone="primary" dir="auto">
              {room.subject}
            </span>
          )}
          <span className="pf-rooms-chip" dir="auto">
            {room.eligibilityLabel}
          </span>
          {needsInvite && (
            <span className="pf-rooms-chip">
              <Lock size={12} aria-hidden="true" />
              Invite code required
            </span>
          )}
          {typeof room.slowModeSeconds === 'number' && room.slowModeSeconds > 0 && (
            <span className="pf-rooms-chip">Slow mode · {room.slowModeSeconds}s</span>
          )}
        </div>
        <h2 dir="auto">{room.title}</h2>
      </div>

      <p className="pf-rooms-preview-summary" dir="auto">
        {room.topicSummary}
      </p>

      <div className="pf-rooms-rules">
        <h3>Room rules</h3>
        {room.rules.length > 0 ? (
          <ul>
            {room.rules.map((rule, index) => (
              <li key={`${room.roomId}-rule-${index}`} dir="auto">
                {rule}
              </li>
            ))}
          </ul>
        ) : (
          <p className="pf-rooms-hint">
            Stay on topic, be respectful, and avoid sharing personal contact information.
          </p>
        )}
      </div>

      {restricted && (
        <div className="pf-rooms-banner" data-tone="danger">
          <ShieldAlert size={18} aria-hidden="true" />
          <span>
            {room.accessState === 'banned'
              ? 'Your access to this room is banned. You can continue reading privately in your Library.'
              : room.accessState === 'revoked'
                ? 'Your membership in this room was revoked. Posting and joining are disabled.'
                : 'This room is currently unavailable.'}
          </span>
        </div>
      )}

      {!room.eligible && !restricted && (
        <div className="pf-rooms-banner" data-tone="warn">
          <ShieldAlert size={18} aria-hidden="true" />
          <span>
            This room is not currently eligible for your account. Your local Library remains
            available for private reading.
          </span>
        </div>
      )}

      {!restricted && room.eligible ? (
        <form className="pf-rooms-join-form" onSubmit={handleSubmit} noValidate>
          <div className="pf-rooms-field">
            <label className="pf-rooms-label" htmlFor={`pf-alias-${room.roomId}`}>
              Room alias (public inside this room)
            </label>
            <input
              id={`pf-alias-${room.roomId}`}
              className="pf-rooms-input"
              type="text"
              dir="auto"
              value={alias}
              maxLength={MAX_ALIAS_LENGTH + 8}
              autoComplete="nickname"
              enterKeyHint={needsInvite ? 'next' : 'done'}
              placeholder="Choose a study alias"
              aria-invalid={aliasError ? 'true' : undefined}
              aria-describedby={
                aliasError ? `pf-alias-err-${room.roomId}` : `pf-alias-hint-${room.roomId}`
              }
              onChange={(event) => {
                setAlias(event.target.value);
                if (aliasError) setAliasError(undefined);
              }}
            />
            <p className="pf-rooms-hint" id={`pf-alias-hint-${room.roomId}`}>
              Use 2–{MAX_ALIAS_LENGTH} characters. Never enter your legal name, email, or phone
              number.
            </p>
            {aliasError && (
              <p className="pf-rooms-error" id={`pf-alias-err-${room.roomId}`}>
                {aliasError}
              </p>
            )}
          </div>

          {needsInvite && (
            <div className="pf-rooms-field">
              <label className="pf-rooms-label" htmlFor={`pf-invite-${room.roomId}`}>
                Invite code
              </label>
              <input
                id={`pf-invite-${room.roomId}`}
                className="pf-rooms-input"
                type="text"
                dir="auto"
                value={inviteCode}
                maxLength={MAX_INVITE_CODE_LENGTH}
                autoComplete="off"
                autoCapitalize="none"
                enterKeyHint="done"
                placeholder="Enter invite code"
                aria-invalid={inviteError ? 'true' : undefined}
                aria-describedby={inviteError ? `pf-invite-err-${room.roomId}` : undefined}
                onChange={(event) => {
                  setInviteCode(event.target.value);
                  if (inviteError) setInviteError(undefined);
                }}
              />
              {inviteError && (
                <p className="pf-rooms-error" id={`pf-invite-err-${room.roomId}`}>
                  {inviteError}
                </p>
              )}
            </div>
          )}

          <div className="pf-rooms-controls">
            <button
              type="submit"
              className="pf-rooms-btn"
              data-variant="primary"
              disabled={!canAttemptJoin}
            >
              {isJoining ? 'Joining room…' : 'Join room'}
            </button>
            <a className="pf-rooms-btn" data-variant="outline" href={localLibraryHref}>
              <BookOpen size={17} aria-hidden="true" />
              Back to local reading
            </a>
          </div>
          {!online && (
            <p className="pf-rooms-hint">You are offline. Reconnect to join this room.</p>
          )}
        </form>
      ) : (
        <div className="pf-rooms-controls">
          <a className="pf-rooms-btn" data-variant="outline" href={localLibraryHref}>
            <BookOpen size={17} aria-hidden="true" />
            Read privately in Library
          </a>
        </div>
      )}
    </section>
  );
}
