'use client';

import { useState, type FormEvent } from 'react';
import { Bell, BellOff, BookmarkCheck, BookmarkPlus, LogOut } from 'lucide-react';
import {
  MAX_REPORT_NOTE_LENGTH,
  REPORT_REASON_OPTIONS,
  sanitizeDisplayAlias,
} from '@/lib/rooms-view';
import type { RoomReportIntent, RoomReportReason } from './types';

export function ParticipantControls({
  roomId,
  roomTitle,
  following,
  muted,
  restricted,
  busyFollowing,
  busyMuting,
  busyLeaving,
  onFollow,
  onMute,
  onLeave,
  onAnnounce,
}: {
  roomId: string;
  roomTitle: string;
  following: boolean;
  muted: boolean;
  restricted: boolean;
  busyFollowing?: boolean;
  busyMuting?: boolean;
  busyLeaving?: boolean;
  onFollow: (roomId: string, following: boolean) => void;
  onMute: (roomId: string, muted: boolean) => void;
  onLeave: (roomId: string) => void;
  onAnnounce: (message: string) => void;
}) {
  const [confirmingLeave, setConfirmingLeave] = useState(false);

  return (
    <>
      <div className="pf-rooms-controls" role="group" aria-label="Room controls">
        {!restricted && (
          <>
            <button
              type="button"
              className="pf-rooms-btn pf-rooms-btn-sm"
              data-variant="outline"
              aria-pressed={following}
              disabled={busyFollowing}
              onClick={() => {
                onFollow(roomId, !following);
                onAnnounce(!following ? `Following ${roomTitle}.` : `Unfollowed ${roomTitle}.`);
              }}
            >
              {following ? (
                <BookmarkCheck size={16} aria-hidden="true" />
              ) : (
                <BookmarkPlus size={16} aria-hidden="true" />
              )}
              {following ? 'Following' : 'Follow'}
            </button>

            <button
              type="button"
              className="pf-rooms-btn pf-rooms-btn-sm"
              data-variant="outline"
              aria-pressed={muted}
              disabled={busyMuting}
              onClick={() => {
                onMute(roomId, !muted);
                onAnnounce(!muted ? `Muted ${roomTitle}.` : `Unmuted ${roomTitle}.`);
              }}
            >
              {muted ? (
                <BellOff size={16} aria-hidden="true" />
              ) : (
                <Bell size={16} aria-hidden="true" />
              )}
              {muted ? 'Muted' : 'Mute'}
            </button>
          </>
        )}

        <button
          type="button"
          className="pf-rooms-btn pf-rooms-btn-sm"
          data-variant="quiet"
          disabled={busyLeaving}
          onClick={() => setConfirmingLeave(true)}
        >
          <LogOut size={16} aria-hidden="true" />
          Leave room
        </button>
      </div>

      {confirmingLeave && (
        <div className="pf-rooms-confirm-bar" role="region" aria-label="Confirm leaving room">
          <span>
            Leave <strong dir="auto">{roomTitle}</strong>? You will need to rejoin explicitly to
            post again.
          </span>
          <div className="pf-rooms-confirm-actions">
            <button
              type="button"
              className="pf-rooms-btn pf-rooms-btn-sm"
              data-variant="outline"
              onClick={() => setConfirmingLeave(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="pf-rooms-btn pf-rooms-btn-sm"
              data-variant="danger"
              disabled={busyLeaving}
              onClick={() => {
                setConfirmingLeave(false);
                onLeave(roomId);
                onAnnounce(`Leaving ${roomTitle}.`);
              }}
            >
              {busyLeaving ? 'Leaving…' : 'Confirm leave'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function InlineReportForm({
  roomId,
  messageId,
  authorId,
  authorAlias,
  busyReporting,
  onSubmit,
  onCancel,
  onAnnounce,
}: {
  roomId: string;
  messageId?: string;
  authorId: string;
  authorAlias: string;
  busyReporting?: boolean;
  onSubmit: (intent: RoomReportIntent) => void;
  onCancel: () => void;
  onAnnounce: (message: string) => void;
}) {
  const [reason, setReason] = useState<RoomReportReason>('harassment');
  const [note, setNote] = useState('');
  const safeAlias = sanitizeDisplayAlias(authorAlias);
  const fieldPrefix = `pf-report-${messageId ?? authorId}`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedNote = note.trim();
    onSubmit({
      roomId,
      ...(messageId ? { messageId } : {}),
      authorId,
      reason,
      ...(cleanedNote ? { note: cleanedNote } : {}),
    });
    onAnnounce('Report submitted for moderation review.');
    onCancel();
  }

  return (
    <form
      className="pf-rooms-report-form"
      aria-label={`Report ${safeAlias}`}
      onSubmit={handleSubmit}
    >
      <h4>
        Report {messageId ? 'message from ' : ''}
        <span dir="auto">{safeAlias}</span>
      </h4>
      <div className="pf-rooms-field">
        <label className="pf-rooms-label" htmlFor={`${fieldPrefix}-reason`}>
          Reason
        </label>
        <select
          id={`${fieldPrefix}-reason`}
          className="pf-rooms-select"
          value={reason}
          onChange={(event) => setReason(event.target.value as RoomReportReason)}
        >
          {REPORT_REASON_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="pf-rooms-field">
        <label className="pf-rooms-label" htmlFor={`${fieldPrefix}-note`}>
          Optional context (do not include personal details)
        </label>
        <textarea
          id={`${fieldPrefix}-note`}
          className="pf-rooms-textarea"
          dir="auto"
          maxLength={MAX_REPORT_NOTE_LENGTH}
          value={note}
          placeholder="Brief note for moderators"
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div className="pf-rooms-confirm-actions">
        <button
          type="button"
          className="pf-rooms-btn pf-rooms-btn-sm"
          data-variant="outline"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="pf-rooms-btn pf-rooms-btn-sm"
          data-variant="danger"
          disabled={busyReporting}
        >
          {busyReporting ? 'Sending report…' : 'Submit report'}
        </button>
      </div>
    </form>
  );
}
