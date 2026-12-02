-- Keep trigger-only functions out of the browser-callable API.
REVOKE EXECUTE ON FUNCTION public.add_room_host_membership() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- These helpers are used by authenticated RLS policies and app checks, not anonymous visitors.
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_room_host(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_room_member(uuid) FROM PUBLIC, anon;

-- Keep published film browsing public without requiring anon to execute is_admin().
DROP POLICY IF EXISTS films_read_published ON public.films;

CREATE POLICY films_read_published_anon
ON public.films
FOR SELECT
TO anon
USING (published = true);

CREATE POLICY films_read_published_authenticated
ON public.films
FOR SELECT
TO authenticated
USING (
  published = true
  OR owner_id = (SELECT auth.uid())
  OR (SELECT public.is_admin())
);
