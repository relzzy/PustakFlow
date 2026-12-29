'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EligibleRoomSummary } from '@/components/room-directory';
import {
  RoomsView,
  type RoomAcknowledgeIntent,
  type RoomJoinIntent,
  type RoomMessage,
  type RoomReportIntent,
  type RoomRetryIntent,
  type RoomSendIntent,
  type RoomSummary,
  type RoomUnreadCursor,
} from '@/components/rooms-view';
import {
  RoomShare,
  type RoomShareDestination,
  type RoomSharePayload,
} from '@/components/room-share';
import {
  ModerationView,
  type ModerationAccessState,
  type ModerationActionIntent,
  type ModerationCase,
} from '@/components/room-moderation';
import { useAccount, usePrivatePreferences } from '@/lib/auth';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  privateRoomChannelName,
  resolveAssignedRoomSpec,
  type RoomAttachmentSummary,
  type RoomInvalidationPayload,
  type TrackAudience,
} from '@/lib/rooms-transport';
import {
  applyPilotRoomEvent,
  createInitialPilotSnapshot,
  createLocalReplyBookmarkStore,
  resolvePilotModerationCapabilities,
  verifyOutboundSharePayload,
} from '@/lib/integration/rooms-pilot';

type ApiRoom = EligibleRoomSummary & {
  trackKey?: string | null;
  audience?: TrackAudience;
  autoJoinEligible?: boolean;
  slowModeSeconds?: number;
  alias?: string;
  role?: 'member' | 'moderator';
  mutedUntil?: string;
  unreadCursor?: RoomUnreadCursor;
};

type ApiMessage = {
  roomId: string;
  messageId: string;
  clientSendId?: string;
  authorId: string;
  alias: string;
  body?: string;
  serverTimestamp: string;
  replyToId?: string;
  deleted?: boolean;
  attachments?: RoomAttachmentSummary[];
};

type RoomsPilotHostProps = {
  initialRooms?: readonly ApiRoom[];
  initialCases?: readonly ModerationCase[];
  isModerator?: boolean;
};

export function RoomsPilotHost(props: RoomsPilotHostProps) {
  const { scope } = useAccount();
  return <RoomsPilotHostInner key={scope} {...props} />;
}

function RoomsPilotHostInner({
  initialRooms = [],
  initialCases = [],
  isModerator = false,
}: RoomsPilotHostProps) {
  const { scope, user, status: accountStatus } = useAccount();
  const { preferences } = usePrivatePreferences();
  const [rooms, setRooms] = useState<readonly ApiRoom[]>(initialRooms);
  const [assignState, setAssignState] = useState<
    | 'loading'
    | 'guest'
    | 'no_track'
    | 'school_track'
    | 'ineligible'
    | 'banned'
    | 'room_not_found'
    | 'assigned'
  >(initialRooms.length > 0 ? 'assigned' : 'loading');
  const [expectedRoomTitle, setExpectedRoomTitle] = useState<string | undefined>(undefined);
  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(
    initialRooms[0]?.roomId,
  );
  const [snapshot, setSnapshot] = useState(() => createInitialPilotSnapshot(scope));
  const [attachmentsByMessage, setAttachmentsByMessage] = useState<
    Record<string, readonly RoomAttachmentSummary[]>
  >({});
  const [pendingAttachments, setPendingAttachments] = useState<RoomAttachmentSummary[]>([]);
  const [hasOlderByRoom, setHasOlderByRoom] = useState<Record<string, boolean>>({});
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [joiningRoomId, setJoiningRoomId] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [uploadError, setUploadError] = useState<string | undefined>(undefined);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareQuestion, setShareQuestion] = useState('');
  const [shareStep, setShareStep] = useState<'compose' | 'preview'>('compose');
  const [shareConfirmed, setShareConfirmed] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | undefined>(undefined);
  const [selectedCaseId, setSelectedCaseId] = useState<string | undefined>(undefined);
  const [statusMessage, setStatusMessage] = useState<string | undefined>(undefined);
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);
  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowserClient>>['channel']> | null>(null);
  const pendingAttachmentIdsRef = useRef<Record<string, readonly string[]>>({});
  const scopeRef = useRef(scope);
  const currentUserId = user?.id;

  useEffect(() => {
    scopeRef.current = scope;
  }, [scope]);

  const bookmarkStore = useMemo(() => createLocalReplyBookmarkStore(scope), [scope]);

  // Load & auto-assign the user's single track room from /api/rooms + /api/rooms/sync-track.
  const refreshRooms = useCallback(async () => {
    const activeScope = scopeRef.current;
    try {
      const res = await fetch('/api/rooms', { cache: 'no-store' });
      if (scopeRef.current !== activeScope) return;
      if (res.status === 401) {
        setAssignState('guest');
        setRooms([]);
        setActiveRoomId(undefined);
        return;
      }
      if (!res.ok) {
        setErrorMessage('Could not load your assigned room right now.');
        return;
      }
      const payload = (await res.json()) as {
        status?: string;
        expectedRoomTitle?: string;
        roomTitle?: string;
        assignedRoom?: ApiRoom | null;
        rooms?: ApiRoom[];
      };
      if (scopeRef.current !== activeScope) return;
      setExpectedRoomTitle(payload.expectedRoomTitle ?? payload.roomTitle);

      if (payload.status === 'needs_sync') {
        const syncRes = await fetch('/api/rooms/sync-track', { method: 'POST' });
        if (scopeRef.current !== activeScope) return;
        const syncPayload = (await syncRes.json().catch(() => ({}))) as {
          status?: string;
          roomTitle?: string;
          assignedRoom?: ApiRoom | null;
        };
        if (syncPayload.roomTitle) setExpectedRoomTitle(syncPayload.roomTitle);
        if (syncPayload.status === 'assigned' && syncPayload.assignedRoom) {
          setRooms([syncPayload.assignedRoom]);
          setActiveRoomId(syncPayload.assignedRoom.roomId);
          setAssignState('assigned');
          setStatusMessage(undefined);
          return;
        }
        setRooms([]);
        setActiveRoomId(undefined);
        setAssignState(
          syncPayload.status === 'school_track' ||
            syncPayload.status === 'no_track' ||
            syncPayload.status === 'banned' ||
            syncPayload.status === 'room_not_found'
            ? syncPayload.status
            : 'ineligible',
        );
        return;
      }

      if (payload.assignedRoom) {
        setRooms([payload.assignedRoom]);
        setActiveRoomId(payload.assignedRoom.roomId);
        setAssignState(payload.status === 'banned' ? 'banned' : 'assigned');
        setStatusMessage(undefined);
        return;
      }

      setRooms([]);
      setActiveRoomId(undefined);
      setAssignState(
        payload.status === 'school_track' ||
          payload.status === 'no_track' ||
          payload.status === 'banned'
          ? payload.status
          : 'ineligible',
      );
    } catch {
      /* Offline: retain current room snapshot gracefully. */
    }
  }, []);

  useEffect(() => {
    if (initialRooms.length === 0) {
      if (accountStatus === 'guest') {
        void Promise.resolve().then(() => {
          setAssignState('guest');
          setRooms([]);
          setActiveRoomId(undefined);
        });
        return;
      }
      if (accountStatus !== 'signed-in') return;
      let live = true;
      void Promise.resolve().then(() => {
        if (live) return refreshRooms();
      });
      return () => {
        live = false;
      };
    }
  }, [scope, accountStatus, initialRooms.length, refreshRooms]);

  const fetchMessages = useCallback(
    async (roomId: string, opts?: { before?: string; signal?: AbortSignal }) => {
      const activeScope = scopeRef.current;
      const params = new URLSearchParams({ limit: '50' });
      if (opts?.before) params.set('before', opts.before);
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`,
          { cache: 'no-store', signal: opts?.signal },
        );
        if (scopeRef.current !== activeScope) return;
        if (!res.ok) {
          if (res.status === 403) {
            setSnapshot((prev) =>
              applyPilotRoomEvent(prev, {
                type: 'room_access_updated',
                roomId,
                access: 'revoked',
              }),
            );
          }
          return;
        }
        const data = (await res.json()) as {
          messages?: ApiMessage[];
          hasOlder?: boolean;
        };
        if (scopeRef.current !== activeScope || !Array.isArray(data.messages)) return;

        setHasOlderByRoom((prev) => ({ ...prev, [roomId]: Boolean(data.hasOlder) }));
        setAttachmentsByMessage((prev) => {
          const next = { ...prev };
          for (const msg of data.messages!) {
            if (msg.attachments && msg.attachments.length > 0) {
              next[msg.messageId] = msg.attachments;
            }
          }
          return next;
        });
        setSnapshot((prev) => {
          let next = applyPilotRoomEvent(prev, {
            type: 'connection_changed',
            connection:
              typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online',
          });
          next = applyPilotRoomEvent(next, {
            type: 'room_access_updated',
            roomId,
            access: 'joined',
          });
          next = applyPilotRoomEvent(next, {
            type: 'page_loaded',
            roomId,
            direction: opts?.before ? 'older' : 'initial',
            messages: data.messages!.map((m) => ({
              roomId: m.roomId,
              messageId: m.messageId,
              authorId: m.authorId,
              alias: m.alias,
              body: m.body,
              serverTimestamp: m.serverTimestamp,
              replyToId: m.replyToId,
              clientSendId: m.clientSendId,
              deleted: m.deleted,
            })),
            hasOlder: Boolean(data.hasOlder),
          });
          return next;
        });
      } catch (err) {
        if (opts?.signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setSnapshot((prev) =>
          applyPilotRoomEvent(prev, {
            type: 'connection_changed',
            connection: 'offline',
          }),
        );
      }
    },
    [],
  );

  const primaryPath = preferences.paths[0];
  const primarySpec = useMemo(
    () =>
      primaryPath
        ? resolveAssignedRoomSpec({ role: primaryPath.role, steps: primaryPath.steps })
        : undefined,
    [primaryPath],
  );
  const orderedRooms = rooms;
  const activeRoom = orderedRooms[0];

  // Track real browser connectivity so chat only shows Offline when internet is actually down.
  useEffect(() => {
    const syncNetwork = () => {
      setSnapshot((prev) =>
        applyPilotRoomEvent(prev, {
          type: 'connection_changed',
          connection: navigator.onLine ? 'online' : 'offline',
        }),
      );
    };
    window.addEventListener('online', syncNetwork);
    window.addEventListener('offline', syncNetwork);
    return () => {
      window.removeEventListener('online', syncNetwork);
      window.removeEventListener('offline', syncNetwork);
    };
  }, []);

  // Subscribe to private Supabase Realtime channel with non-blocking HTTP polling fallback.
  // Never pause sending on CHANNEL_ERROR/TIMED_OUT while the browser is online.
  useEffect(() => {
    if (!activeRoomId || !activeRoom?.joined) return;
    let live = true;
    let inFlight = false;
    let pollController: AbortController | null = null;
    const pollOnce = async () => {
      if (!live || inFlight || document.visibilityState !== 'visible' || navigator.onLine === false) {
        return;
      }
      inFlight = true;
      const controller = new AbortController();
      pollController = controller;
      try {
        await fetchMessages(activeRoomId, { signal: controller.signal });
      } finally {
        if (pollController === controller) pollController = null;
        inFlight = false;
      }
    };
    const poll = setInterval(() => {
      void pollOnce();
    }, 4000);

    void Promise.resolve().then(() => {
      if (live) return fetchMessages(activeRoomId);
    });

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return () => {
        live = false;
        pollController?.abort();
        clearInterval(poll);
      };
    }

    const channel = supabase
      .channel(privateRoomChannelName(activeRoomId), { config: { private: true } })
      .on('broadcast', { event: 'invalidation' }, () => {
        if (live) void fetchMessages(activeRoomId);
      })
      .subscribe((status) => {
        if (!live) return;
        if (status === 'SUBSCRIBED') {
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'connection_changed',
              connection: 'online',
            }),
          );
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          // Stay usable via HTTP + polling instead of locking the composer on "Reconnecting…".
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'connection_changed',
              connection: navigator.onLine === false ? 'offline' : 'online',
            }),
          );
        }
      });

    channelRef.current = channel;

    return () => {
      live = false;
      pollController?.abort();
      clearInterval(poll);
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [activeRoomId, activeRoom?.joined, fetchMessages]);

  const roomSummaries = useMemo<RoomSummary[]>(
    () =>
      orderedRooms.map((r) => ({
        roomId: r.roomId,
        title: r.title,
        subject: r.subject,
        topicSummary:
          r.topicSummary ??
          ('matchReason' in r && typeof r.matchReason === 'string'
            ? r.matchReason
            : 'Invite-only verified adult circle.'),
        rules: [
          'Cite concepts and attach PNG/JPEG/WebP (≤5 MB) or PDF (≤15 MB) only if you have permission to share.',
          'Never share personal contact details, emails, or external links.',
          'Peer replies are discussion, not checked book evidence.',
        ],
        eligibilityLabel: r.eligibilityLabel ?? 'Verified adult room',
        eligible: r.eligible,
        joined: Boolean(r.joined),
        accessState: r.accessState ?? (r.eligible ? 'available' : 'inaccessible'),
        slowModeSeconds: r.slowModeSeconds,
        hasOlder: hasOlderByRoom[r.roomId] ?? false,
        loadingOlder,
        unreadCursor: r.unreadCursor,
      })),
    [orderedRooms, hasOlderByRoom, loadingOlder],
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

  const activeMessages = useMemo<RoomMessage[]>(() => {
    if (!activeRoomId) return [];
    const room = snapshot.rooms[activeRoomId];
    if (!room) return [];
    const persisted = Object.values(room.messagesById).map((m) => ({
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
      isSelf: Boolean(currentUserId && m.authorId === currentUserId),
      attachments: attachmentsByMessage[m.messageId],
    }));
    const pending = Object.values(room.pendingByClientSendId).map((p) => ({
      roomId: p.roomId,
      messageId: `pending:${p.clientSendId}`,
      clientSendId: p.clientSendId,
      authorId: p.authorId,
      alias: p.alias,
      body: p.body,
      serverTimestamp: p.createdAt,
      replyToId: p.replyToId,
      status: p.status,
      isSelf: true,
      errorMessage: p.error,
    }));
    return [...persisted, ...pending];
  }, [activeRoomId, snapshot, attachmentsByMessage, currentUserId]);

  const handleJoin = useCallback(
    async (intent: RoomJoinIntent) => {
      setJoiningRoomId(intent.roomId);
      setErrorMessage(undefined);
      try {
        const res = await fetch('/api/rooms/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId: intent.roomId, alias: intent.alias }),
        });
        const data = (await res.json()) as { error?: string; alias?: string };
        if (!res.ok) {
          setErrorMessage(data.error ?? 'Could not join room.');
          return;
        }
        setStatusMessage(`Joined room as ${data.alias ?? intent.alias}.`);
        await refreshRooms();
        setActiveRoomId(intent.roomId);
        await fetchMessages(intent.roomId);
      } catch {
        setErrorMessage('Network error while joining room.');
      } finally {
        setJoiningRoomId(undefined);
      }
    },
    [refreshRooms, fetchMessages],
  );

  const handleUploadAttachment = useCallback(async (roomId: string, file: File) => {
    setUploadError(undefined);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const maxBytes = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      setUploadError(
        `${isPdf ? 'PDFs' : 'Images'} must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller.`,
      );
      return;
    }
    setUploadingAttachment(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/attachments/upload`, {
        method: 'POST',
        body: form,
      });
      const data = (await res.json()) as {
        attachment?: RoomAttachmentSummary;
        error?: string;
      };
      if (!res.ok || !data.attachment) {
        setUploadError(data.error ?? 'Could not upload file.');
        return;
      }
      setPendingAttachments((prev) => [...prev, data.attachment!]);
      setStatusMessage(`Attached ${data.attachment.filename}.`);
    } catch {
      setUploadError('Upload failed. Check your connection and try again.');
    } finally {
      setUploadingAttachment(false);
    }
  }, []);

  const transmitMessage = useCallback(
    async (intent: RoomSendIntent) => {
      setSending(true);
      setErrorMessage(undefined);
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(intent.roomId)}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            body: intent.body,
            clientSendId: intent.clientSendId,
            ...(intent.replyToId ? { replyToId: intent.replyToId } : {}),
            ...(intent.attachmentIds && intent.attachmentIds.length > 0
              ? { attachmentIds: intent.attachmentIds }
              : {}),
          }),
        });
        const data = (await res.json()) as {
          message?: ApiMessage;
          invalidation?: RoomInvalidationPayload;
          error?: string;
        };
        if (!res.ok || !data.message) {
          setSnapshot((prev) =>
            applyPilotRoomEvent(prev, {
              type: 'send_failed',
              roomId: intent.roomId,
              clientSendId: intent.clientSendId,
              error: data.error ?? 'Message could not be sent.',
              retryable: true,
            }),
          );
          return;
        }
        if (data.message.attachments && data.message.attachments.length > 0) {
          setAttachmentsByMessage((prev) => ({
            ...prev,
            [data.message!.messageId]: data.message!.attachments!,
          }));
        }
        setSnapshot((prev) =>
          applyPilotRoomEvent(prev, {
            type: 'send_acked',
            roomId: intent.roomId,
            clientSendId: intent.clientSendId,
            message: {
              roomId: data.message!.roomId,
              messageId: data.message!.messageId,
              authorId: data.message!.authorId,
              alias: data.message!.alias,
              body: data.message!.body,
              serverTimestamp: data.message!.serverTimestamp,
              replyToId: data.message!.replyToId,
              clientSendId: data.message!.clientSendId,
              deleted: data.message!.deleted,
            },
          }),
        );
        delete pendingAttachmentIdsRef.current[intent.clientSendId];
        if (intent.attachmentIds?.length) {
          const sentIds = new Set(intent.attachmentIds);
          setPendingAttachments((prev) => prev.filter((a) => !sentIds.has(a.id)));
        }
        if (data.invalidation && channelRef.current) {
          void Promise.resolve(
            channelRef.current.send({
              type: 'broadcast',
              event: 'invalidation',
              payload: data.invalidation,
            }),
          ).catch(() => {
            /* Broadcast is best-effort; HTTP polling catches up automatically. */
          });
        }
      } catch {
        setSnapshot((prev) =>
          applyPilotRoomEvent(prev, {
            type: 'send_failed',
            roomId: intent.roomId,
            clientSendId: intent.clientSendId,
            error: 'Offline or network error. Tap Retry to send again.',
            retryable: true,
          }),
        );
      } finally {
        setSending(false);
      }
    },
    [],
  );

  const handleSend = useCallback(
    (intent: RoomSendIntent) => {
      if (intent.attachmentIds?.length) {
        pendingAttachmentIdsRef.current[intent.clientSendId] = intent.attachmentIds;
      }
      const alias = activeRoom?.alias ?? 'Reader';
      setSnapshot((prev) =>
        applyPilotRoomEvent(prev, {
          type: 'send_optimistic',
          roomId: intent.roomId,
          clientSendId: intent.clientSendId,
          authorId: user?.id ?? scope,
          alias,
          body: intent.body,
          createdAt: new Date().toISOString(),
          replyToId: intent.replyToId,
        }),
      );
      void transmitMessage(intent);
    },
    [activeRoom?.alias, user?.id, scope, transmitMessage],
  );

  const handleRetry = useCallback(
    (intent: RoomRetryIntent) => {
      const pending = snapshot.rooms[intent.roomId]?.pendingByClientSendId[intent.clientSendId];
      if (!pending) return;
      setSnapshot((prev) =>
        applyPilotRoomEvent(prev, {
          type: 'send_retry',
          roomId: intent.roomId,
          clientSendId: intent.clientSendId,
        }),
      );
      const attachmentIds = pendingAttachmentIdsRef.current[pending.clientSendId];
      void transmitMessage({
        roomId: pending.roomId,
        clientSendId: pending.clientSendId,
        body: pending.body,
        replyToId: pending.replyToId,
        ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {}),
      });
    },
    [snapshot.rooms, transmitMessage],
  );

  const handleFetchOlder = useCallback(
    async (roomId: string) => {
      const room = snapshot.rooms[roomId];
      const oldest = room
        ? Object.values(room.messagesById).sort((a, b) =>
            a.serverTimestamp.localeCompare(b.serverTimestamp),
          )[0]
        : undefined;
      if (!oldest) return;
      setLoadingOlder(true);
      try {
        await fetchMessages(roomId, { before: oldest.serverTimestamp });
      } finally {
        setLoadingOlder(false);
      }
    },
    [snapshot.rooms, fetchMessages],
  );

  const handleAcknowledge = useCallback(async (intent: RoomAcknowledgeIntent) => {
    setSnapshot((prev) =>
      applyPilotRoomEvent(prev, {
        type: 'read_cursor_updated',
        roomId: intent.roomId,
        cursor: intent.cursor,
      }),
    );
    try {
      await fetch(`/api/rooms/${encodeURIComponent(intent.roomId)}/cursor`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(intent.cursor),
      });
    } catch {
      /* Cursor sync will retry on next read acknowledgment. */
    }
  }, []);

  const handleReport = useCallback(async (intent: RoomReportIntent) => {
    setReporting(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(intent.roomId)}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(intent.messageId ? { messageId: intent.messageId } : {}),
          reason: intent.reason,
          ...(intent.note ? { note: intent.note } : {}),
        }),
      });
      if (res.ok) setStatusMessage('Report submitted for moderator review.');
      else setErrorMessage('Could not submit report.');
    } catch {
      setErrorMessage('Network error submitting report.');
    } finally {
      setReporting(false);
    }
  }, []);

  const handleShareSubmit = useCallback(
    async (payload: RoomSharePayload) => {
      const checked = verifyOutboundSharePayload(payload);
      if (!checked.ok) {
        setErrorMessage(checked.reason);
        return;
      }
      setErrorMessage(undefined);
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(checked.payload.roomId)}/messages`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              body: checked.payload.approvedExcerpt
                ? `${checked.payload.question}\n\n> ${checked.payload.approvedExcerpt}`
                : checked.payload.question,
              clientSendId: checked.payload.clientSendId,
              ...(checked.payload.parentId ? { replyToId: checked.payload.parentId } : {}),
            }),
          },
        );
        if (!res.ok) {
          setErrorMessage(
            'Could not share question with the room. Verify membership and try again.',
          );
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          invalidation?: RoomInvalidationPayload;
        };
        setShareStatus('Shared with room.');
        setShareOpen(false);
        setShareQuestion('');
        setShareConfirmed(false);
        if (data.invalidation && channelRef.current) {
          void Promise.resolve(
            channelRef.current.send({
              type: 'broadcast',
              event: 'invalidation',
              payload: data.invalidation,
            }),
          ).catch(() => {
            /* Broadcast is best-effort; HTTP refresh runs immediately below. */
          });
        }
        await fetchMessages(checked.payload.roomId);
      } catch {
        setErrorMessage('Offline or network error while sharing. Your send ID is preserved.');
      }
    },
    [fetchMessages],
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
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {assignState === 'loading' && (
        <section
          aria-live="polite"
          style={{
            background: 'var(--sheet)',
            border: '1px solid var(--line)',
            borderRadius: '16px',
            padding: '2rem',
            textAlign: 'center',
            color: 'var(--muted)',
          }}
        >
          Opening your assigned course room…
        </section>
      )}

      {assignState === 'guest' && (
        <section
          style={{
            background: 'var(--sheet)',
            border: '1px solid var(--line)',
            borderRadius: '16px',
            padding: '2rem',
            display: 'grid',
            gap: '0.75rem',
            justifyItems: 'center',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: 0, fontFamily: 'var(--literary)' }}>Your track room</h2>
          <p style={{ margin: 0, color: 'var(--muted)', maxWidth: '46ch' }}>
            Each course category has one dedicated room (for example, BCA · Semester 1 or
            Engineering Entrance). Sign in and pick your track in Profile to be placed into it
            automatically.
          </p>
          <Link
            href="/auth?next=/rooms"
            className="button primary"
            style={{ textDecoration: 'none' }}
          >
            Sign in to join your room
          </Link>
        </section>
      )}

      {assignState === 'no_track' && (
        <section
          style={{
            background: 'var(--sheet)',
            border: '1px solid var(--line)',
            borderRadius: '16px',
            padding: '2rem',
            display: 'grid',
            gap: '0.75rem',
            justifyItems: 'center',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: 0, fontFamily: 'var(--literary)' }}>Pick your track first</h2>
          <p style={{ margin: 0, color: 'var(--muted)', maxWidth: '46ch' }}>
            PustakFlow automatically places you in the single group chat for your chosen track —
            for example, BCA · Semester 1 or BE / B.Tech · Semester 3. Choose your learning path in
            Profile to get added right away.
          </p>
          <Link href="/profile" className="button primary" style={{ textDecoration: 'none' }}>
            Choose track in Profile
          </Link>
        </section>
      )}

      {assignState === 'school_track' && (
        <section
          style={{
            background: 'var(--sheet)',
            border: '1px solid var(--line)',
            borderRadius: '16px',
            padding: '2rem',
            display: 'grid',
            gap: '0.75rem',
            justifyItems: 'center',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: 0, fontFamily: 'var(--literary)' }}>School tracks stay separate</h2>
          <p style={{ margin: 0, color: 'var(--muted)', maxWidth: '50ch' }}>
            Your saved track ({primarySpec?.label ?? expectedRoomTitle ?? 'School'}) belongs to a
            separate K–12 cohort and is kept isolated from adult rooms for student safety. Your
            Library, Study plan, and Smriti remain available.
          </p>
          <Link href="/profile" className="button" style={{ textDecoration: 'none' }}>
            Manage track in Profile
          </Link>
        </section>
      )}

      {(assignState === 'ineligible' || assignState === 'room_not_found' || assignState === 'banned') && (
        <section
          style={{
            background: 'var(--sheet)',
            border: '1px solid var(--line)',
            borderRadius: '16px',
            padding: '2rem',
            display: 'grid',
            gap: '0.75rem',
            justifyItems: 'center',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: 0, fontFamily: 'var(--literary)' }}>
            {expectedRoomTitle ?? primarySpec?.title ?? 'Your track room'}
          </h2>
          <p style={{ margin: 0, color: 'var(--muted)', maxWidth: '50ch' }}>
            {assignState === 'banned'
              ? 'Your access to this track room has been suspended.'
              : assignState === 'room_not_found'
                ? 'This track room is not active yet. Change your track in Profile or check back soon.'
                : 'Your account is not yet verified for adult Live Rooms. Once verified, you will be added automatically to this single track room.'}
          </p>
          <Link href="/profile" className="button" style={{ textDecoration: 'none' }}>
            Open Profile
          </Link>
        </section>
      )}

      {assignState === 'assigned' && (
        <RoomsView
          assignedMode
          headerSubtitle={
            activeRoom
              ? `Assigned from your track: ${activeRoom.title}`
              : 'Your single course room, assigned automatically from your profile track.'
          }
          changeTrackHref="/profile"
          scopeKey={scope}
          rooms={roomSummaries}
          activeRoomId={activeRoomId}
          messages={activeMessages}
          memberState={
            activeRoom
              ? {
                  roomId: activeRoom.roomId,
                  alias: activeRoom.alias,
                  joined: Boolean(activeRoom.joined),
                  following: true,
                  muted: false,
                  blockedAuthorIds: [],
                  accessState: activeRoom.accessState,
                  unreadCursor: activeRoom.unreadCursor,
                  slowModeUntil: activeRoom.mutedUntil,
                }
              : undefined
          }
          connectionState={snapshot.connection}
          statusMessage={statusMessage ?? shareStatus}
          errorMessage={errorMessage}
          busy={{
            joiningRoomId,
            sending,
            fetchingOlder: loadingOlder,
            uploadingAttachment,
            reporting,
          }}
          pendingAttachments={pendingAttachments}
          uploadError={uploadError}
          onUploadAttachment={(roomId, file) => {
            void handleUploadAttachment(roomId, file);
          }}
          onRemovePendingAttachment={(id) => {
            setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
          }}
          onSelectRoom={(roomId) => {
            setActiveRoomId(roomId);
            setPendingAttachments([]);
            setUploadError(undefined);
          }}
          onJoin={(intent) => {
            void handleJoin(intent);
          }}
          onSend={handleSend}
          onRetry={handleRetry}
          onFetchOlder={(roomId) => {
            void handleFetchOlder(roomId);
          }}
          onAcknowledge={(intent) => {
            void handleAcknowledge(intent);
          }}
          onFollow={(roomId, following) => {
            setStatusMessage(`${following ? 'Following' : 'Unfollowed'} ${roomId}.`);
          }}
          onMute={(roomId, muted) => {
            setStatusMessage(`${muted ? 'Muted' : 'Unmuted'} ${roomId}.`);
          }}
          onLeave={() => {
            setStatusMessage('To switch rooms, change your learning track in Profile.');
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
            void handleReport(intent);
          }}
        />
      )}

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
