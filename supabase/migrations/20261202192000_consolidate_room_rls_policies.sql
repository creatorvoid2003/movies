DROP POLICY IF EXISTS profiles_read_own ON public.profiles;
DROP POLICY IF EXISTS profiles_read_room_members ON public.profiles;
CREATE POLICY profiles_read_own_or_room_members
ON public.profiles
FOR SELECT
TO authenticated
USING (
  id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1
    FROM public.room_members rm
    WHERE rm.user_id = profiles.id
      AND public.is_room_member(rm.room_id)
  )
);

DROP POLICY IF EXISTS room_members_host_manage ON public.room_members;
DROP POLICY IF EXISTS room_members_leave_self ON public.room_members;
CREATE POLICY room_members_host_or_self_leave
ON public.room_members
FOR DELETE
TO authenticated
USING (
  public.is_room_host(room_id)
  OR (
    user_id = (SELECT auth.uid())
    AND member_role = 'viewer'
  )
);
