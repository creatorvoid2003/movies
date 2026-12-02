-- Allow only active members of an open private room to use its
-- private Realtime Broadcast channel. Topic format:
-- movies-private:<room UUID>
-- Keep the Realtime "Allow public access" setting disabled as well.

create policy "private_room_broadcast_members_receive"
on realtime.messages
for select
to authenticated
using (
  extension = 'broadcast'
  and exists (
    select 1
    from public.room_members m
    join public.rooms r on r.id = m.room_id
    where m.user_id = (select auth.uid())
      and r.visibility = 'private'
      and r.status = 'open'
      and (select realtime.topic()) = 'movies-private:' || r.id::text
  )
);

create policy "private_room_broadcast_members_send"
on realtime.messages
for insert
to authenticated
with check (
  extension = 'broadcast'
  and exists (
    select 1
    from public.room_members m
    join public.rooms r on r.id = m.room_id
    where m.user_id = (select auth.uid())
      and r.visibility = 'private'
      and r.status = 'open'
      and (select realtime.topic()) = 'movies-private:' || r.id::text
  )
);
