-- Enable private Supabase Realtime broadcast channels (`room:<uuid>:private`)
-- for active members of each room so live chat connects cleanly without CHANNEL_ERROR.

drop policy if exists room_realtime_select on realtime.messages;
create policy room_realtime_select
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and split_part((select realtime.topic()), ':', 1) = 'room'
    and split_part((select realtime.topic()), ':', 3) = 'private'
    and split_part((select realtime.topic()), ':', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and pf_private.is_active_member(
      split_part((select realtime.topic()), ':', 2)::uuid,
      (select auth.uid())
    )
  );

drop policy if exists room_realtime_insert on realtime.messages;
create policy room_realtime_insert
  on realtime.messages
  for insert
  to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and split_part((select realtime.topic()), ':', 1) = 'room'
    and split_part((select realtime.topic()), ':', 3) = 'private'
    and split_part((select realtime.topic()), ':', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and pf_private.is_active_member(
      split_part((select realtime.topic()), ':', 2)::uuid,
      (select auth.uid())
    )
  );
