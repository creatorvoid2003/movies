# Movies Authentication Setup

The browser frontend connects to the Supabase project movies-cinema using the public publishable key in assets/js/supabase-config.js. A publishable key is intended for browser use; never put a Supabase service-role key in this repository.

## Supabase URL configuration

In the Supabase dashboard for movies-cinema:

1. Open **Authentication → URL Configuration**.
2. Set **Site URL** to the deployed Movies origin: https://creatorvoid2003.github.io.
3. Add these redirect URLs:
   - https://creatorvoid2003.github.io/movies/auth.html
   - https://creatorvoid2003.github.io/movies/auth.html?reset=1
4. If developing locally, add the local origin and auth paths too.

Do not use a broad wildcard unless it is genuinely needed.

## Email confirmation

Email confirmation is part of the sign-up flow. A new user must open the confirmation link before signing in. The link returns to auth.html. Email delivery and rate limits depend on Supabase Auth configuration.

## Public-room guest access

Public rooms are designed to allow visitors to join without creating a regular email/password account. The frontend calls Supabase signInAnonymously(); Supabase anonymous users use the PostgreSQL authenticated role, so the same RLS policies still apply. This is different from the unauthenticated anon API role, which has been restricted to reading published film rows only.

To enable guest entry:

1. Open the Supabase project dashboard.
2. Go to **Authentication → Providers**.
3. Find **Anonymous Sign-Ins** and enable it.
4. Save the setting.
5. Test joining a public room from a separate browser session.

Important: anonymous users cannot recover the same guest account after signing out, clearing browser data, or switching devices unless they link a permanent sign-in method. Guests should use the same browser session for their visit.

Before a wider public launch, consider CAPTCHA protection to reduce automated anonymous account creation. Supabase supports CAPTCHA providers, but the frontend must also collect and send the CAPTCHA token; do not enable the dashboard toggle until that frontend integration is complete.

Official guide: https://supabase.com/docs/guides/auth/auth-anonymous

## Password protection and the zero-budget plan

The app requires passwords of at least 8 characters and uses email confirmation. Supabase's leaked-password protection is currently disabled. Current Supabase documentation says leaked-password protection is available on Pro and above, so it cannot be enabled on this Free project without changing the budget. Do not upgrade just to clear this warning.

Official guide: https://supabase.com/docs/guides/auth/password-security

## Administrator access

New registrations are ordinary viewer accounts. Users cannot grant themselves administrator access through the website.

After the intended owner has registered and confirmed their email, grant admin access from the Supabase SQL Editor using the account email:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin'
from auth.users
where lower(email) = lower('REPLACE_WITH_OWNER_EMAIL')
on conflict (user_id) do update set role = excluded.role;
```

Replace the placeholder with the intended account email before running the query. Only trusted project owners should run this statement. Never expose the service-role key.

The Studio frontend checks the signed-in user's admin role, and database RLS/storage policies enforce the corresponding operations. Keep both layers in place.

## Current scope

- Registration, sign-in, sign-out, and password-reset request/update are implemented in the frontend.
- A profile row is created automatically by the database trigger when an Auth user is created.
- Room membership, chat, playback, and film permissions are enforced by database Row Level Security.
- Studio draft, upload, and publishing operations use authenticated administrator checks and private storage.
- Anonymous guest sign-in still needs to be enabled in the Supabase dashboard and tested.
- Authentication must be tested on the actual deployed website before inviting other viewers.
