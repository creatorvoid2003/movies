-- Admin role assignments are managed only by trusted project owners.
-- Browser clients must use the narrowly scoped is_admin() SECURITY DEFINER check;
-- they must never receive direct table privileges (TRUNCATE bypasses RLS).
REVOKE ALL PRIVILEGES ON TABLE public.user_roles FROM anon, authenticated;
