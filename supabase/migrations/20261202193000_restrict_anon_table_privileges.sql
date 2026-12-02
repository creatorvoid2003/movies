-- Browser guests use Supabase anonymous Auth sessions and therefore the authenticated role.
-- Keep the unauthenticated anon role limited to reading published catalogue rows.
REVOKE ALL ON TABLE
  public.film_drafts,
  public.films,
  public.profiles,
  public.room_members,
  public.room_message_reports,
  public.room_messages,
  public.room_moderation,
  public.room_playback_state,
  public.rooms,
  public.user_roles,
  public.user_watchlist
FROM anon;

GRANT SELECT ON TABLE public.films TO anon;
