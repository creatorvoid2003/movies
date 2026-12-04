# Movies — Free Virtual Cinema

> **AI developer handoff and project source of truth.** Read this document and inspect the repository before changing code. This file describes the product requirements, current state, architecture direction, and ordered roadmap. Planned features are not necessarily implemented.

## 1. Project identity

- **Name:** Movies
- **Repository:** `creatorvoid2003/movies`
- **Branch:** `main`
- **Product:** A free, browser-based virtual cinema.
- **Development context:** Android-first; the owner manages the project primarily from an Android phone.
- **Budget:** Zero. Use genuinely free/open-source tools and free service tiers only.
- **Core goal:** Let people watch an authorized film together online in a shared room, with synchronized playback and optional voice/video communication.

This is not a paid streaming subscription service. Viewers must not pay to join rooms or watch films. Do not add tickets, subscriptions, payment gateways, paid APIs, paid-only features, or automatic billing unless the owner explicitly changes this requirement.

## 2. Product requirements

### Viewer experience

A viewer should eventually be able to:
1. Open the website on Android, another phone, tablet, or desktop.
2. Browse a library of available films.
3. Join an open public chat room or create/join an invitation-only private cinema room.
4. In private rooms, watch the room's selected published film with host-controlled synchronized playback.
5. In private rooms, optionally join a small video call and enable a microphone or camera only when wanted.
6. Use live room text chat and share a private invitation link.

Public rooms are chat-only: movie playback and private camera/microphone controls are disabled there. Published films remain playable from the standalone library and inside private cinema rooms.

### Administrator experience

An authorized administrator should eventually be able to:
1. Sign in to a protected admin area.
2. Select a film file from their own phone/computer storage.
3. Upload it into project-controlled cloud storage.
4. Add/edit film title, description, poster, genre/category, and metadata.
5. Publish/unpublish the film.
6. See upload progress and clear error/success states.

**Storage requirement:** The administrator uploads a file from their device to cloud storage. The website must not depend on the administrator's phone staying online or serving the movie. Once uploaded, the film must remain available independently of that device.

## 3. Non-negotiable constraints

### Zero budget
- Prefer open-source tools and free service tiers.
- Do not introduce paid APIs, paid hosting, paid storage, paid TURN services, or paid build tools as required dependencies.
- Check current free-tier quotas, bandwidth, file-size limits, regional availability, and terms before choosing a provider; limits change.
- Never promise unlimited storage, uploads, viewers, rooms, or bandwidth.
- If a feature cannot reliably operate within free limits, explain the limitation and propose a genuinely free alternative or smaller initial scope. Do not silently introduce a paid dependency.

### Mobile-first
- Prioritize Android phone layouts and touch controls, while supporting tablet and desktop.
- Keep pages lightweight for slower mobile connections.
- Use accessible labels, keyboard focus styles, readable contrast, and clear permission/error messages.
- Give the owner short, sequential instructions when their action is required.

### Code quality
- Keep code clean, minimal, structured, and maintainable.
- Inspect existing files and functions before editing.
- Reuse existing code where sensible. Avoid duplicate files, duplicate handlers, unnecessary abstractions, and needless dependencies.
- Make one small, testable feature at a time.
- Keep secrets out of frontend code and Git history.
- Never claim a feature works merely because its interface exists.

### Film rights
Only upload films the administrator owns or is authorized to distribute, including public-domain or appropriately licensed works. Do not build DRM bypasses or unauthorized film distribution features. The uploader is responsible for confirming distribution rights.

## 4. Current repository structure

```text
movies/
├── .github/workflows/static.yml
├── scripts/validate-site.py
├── supabase/
│   ├── functions/
│   │   ├── get-film-playback/
│   │   └── get-film-poster/
│   └── migrations/
├── docs/
│   ├── auth-setup.md
│   └── storage-architecture.md
├── assets/
│   ├── css/style.css
│   └── js/
│       ├── auth.js
│       ├── room-chat.js
│       ├── local-media.js
│       ├── private-room-call.js
│       ├── private-room-playback.js
│       ├── studio-upload.js
│       └── other page modules
├── index.html
├── library.html
├── film.html
├── rooms.html
├── watch.html
├── admin.html
├── account.html
└── README.md
```

Keep this structure unless a clear need justifies a small, organized extension. Add new modules in descriptive folders rather than allowing one script to become unmaintainable.

## 5. Current implementation status — checked 2026-12-04

**Live site:** https://creatorvoid2003.github.io/movies/  
**Repository:** https://github.com/creatorvoid2003/movies  
**Backend:** Supabase project `whyguixombtnvfullffz`  
**Hosting:** GitHub Pages; no paid hosting dependency.

### Natural world design — visual progress checked 2026-12-04

- [x] Shared natural colour palette and atmospheric sky across the site's destinations.
- [x] Drifting cloud layers, sunlight, distant mountain ridges, and forest silhouettes on the home environment.
- [x] Distinct natural colour environments for Explore, Rooms, Cinema, and Studio.
- [x] Shared destination trail linking the main site areas.
- [x] Reduced-motion handling for the environmental animation.
- [x] Home page has an interactive 3D Earth (Three.js `0.160.0` and free three-globe day/night textures, both loaded from jsDelivr at runtime): drag to rotate, zoom, real day/night boundary from the visitor's clock, and clickable pins that fly to Explore, Plaza (Rooms), Cinema, and Studio. Falls back to the CSS landscape if WebGL or a texture fails.
- [ ] The 3D Earth is **not yet verified in a real browser** (the build sandbox could not reach the CDN). It has no clouds, terrain relief, or street-level detail, and the sun position ignores the equation of time. Pin locations are symbolic. Only the home page has it; other pages keep the CSS environment. Do not describe the whole site as a 3D world.
- [ ] Visual inspection on a real Android device is still required; automated deployment checks do not prove the visual result on the owner's phone.

### Implemented in the repository

- [x] Responsive pages for Home, Explore, Film details, Rooms, Viewing Room, Studio, Account, and Auth.
- [x] Supabase email authentication and account/profile flows.
- [x] Admin role checks and protected Studio operations.
- [x] Film draft metadata stored in Supabase.
- [x] Private `film-videos` and `film-posters` storage buckets with administrator/owner-scoped policies.
- [x] Video uploads with progress reporting; TUS resumable uploads for files above 6 MiB.
- [x] Current per-file upload ceiling: 50 MiB. This is a hard limit, not an unlimited upload service.
- [x] Poster upload and private poster signing.
- [x] Admin publish/unpublish flow; published catalogue entries can request six-hour signed playback links.
- [x] Public room directory, open joining, configurable room capacity (5/10/20/30/50), and database-side capacity checks.
- [x] Private rooms with hashed invitation codes, membership verification, and capacity checks.
- [x] Live room chat, message length/cooldown enforcement, viewer reporting, and host message moderation.
- [x] Room participant list and presence heartbeat.
- [x] Private-room camera/microphone controls; media capture starts only after the user enables a device.
- [x] First WebRTC private-call implementation, with a four-device limit and listen-only joining.
- [x] Private-room host-controlled playback synchronization code using `room_playback_state`.
- [x] Public rooms are chat-only. Their movie player and private camera/microphone controls are hidden and public rooms are created without a linked film.
- [x] GitHub Actions validation for JavaScript syntax, local script/stylesheet references, duplicate HTML IDs, and key privacy/security invariants before Pages deployment.
- [x] Shared Supabase browser client reused across the viewing-room chat, navigation, private call, and private playback modules to avoid duplicate Auth clients.
- [x] Supabase migrations for room security, private Realtime access, chat moderation, function permissions, RLS policy consolidation, and foreign-key indexes.

### Important verification boundaries

The following are implemented in code or configured in the backend, but are **not yet proven end-to-end**:

- [ ] Private synchronized playback tested with two separate devices.
- [ ] Private video/audio call tested with two separate devices.
- [ ] WebRTC call tested across different mobile networks. The current call uses STUN only; no TURN relay is configured, so some networks may not connect.
- [ ] Public guest joining tested after confirming Supabase Anonymous Sign-Ins is enabled.
- [ ] Full Studio upload, publish, and signed-out playback tested from a second device.
- [ ] Android, tablet, and desktop visual regression pass.
- [ ] Recovery tests for interrupted uploads, dropped room connections, and expired playback links.

### Known limits and intentionally unconnected services

- Supabase Free storage and bandwidth are limited. The configured 50 MiB per-file cap does not mean unlimited total storage or streaming.
- The AI metadata assistant is not connected to an AI service.
- Google Drive and Microsoft OneDrive are documented future integrations; neither is connected.
- No video transcoding, adaptive bitrate streaming, DRM, guaranteed high concurrency, or unlimited bandwidth is provided.
- Public rooms do not play films. Use a private room with a selected published film for shared viewing.
- Only publish films the administrator owns or is authorized to distribute.

### Supabase security review notes

- Public access to trigger-only functions and anonymous execution of room/admin helper functions has been removed.
- Public film browsing uses a separate `anon` read policy that does not call admin helper functions. The `anon` role has been stripped of table privileges everywhere else; guests use the `authenticated` role after anonymous Auth sign-in.
- The `user_roles` table intentionally has RLS enabled with no client-facing policies; role checks use a restricted helper.
- Remaining SECURITY DEFINER helpers are used intentionally for RLS checks, room counts, and membership heartbeat cleanup. They must remain narrowly scoped and tested.
- Supabase's leaked-password protection is disabled. Current Supabase documentation says this feature is available on Pro and above, so it is not an actionable setting on this zero-budget Free project. Do not upgrade just to clear the advisor warning; keep the app's minimum password length and email confirmation, and revisit only if the plan changes.

## 6. Current architecture

### Frontend and hosting
- Plain HTML, CSS, and browser JavaScript; no framework build step.
- GitHub Pages serves the static site.
- `scripts/validate-site.py` checks all local JavaScript syntax and local script/stylesheet references during deployment.

### Supabase
- Auth: email sessions; public-room guest entry attempts Supabase anonymous Auth sessions. Anonymous Sign-Ins still need confirmation in project settings (the database currently shows no anonymous accounts).
- Database: profiles, films, film drafts, rooms, room members, room messages, moderation, reports, watchlists, and playback state.
- Realtime: room chat, room membership updates, playback state, and private-room Broadcast signaling.
- Storage: private film and poster buckets.
- Edge Functions: `get-film-playback` and `get-film-poster`; both verify the film is published and issue time-limited signed links.

### Room behavior
- **Public room:** open join, server-enforced capacity, live chat, no film playback, no private video-call controls.
- **Private room:** invitation link, membership checks, selected published film, host-controlled playback sync, and optional small WebRTC call.
- The private call is currently limited to four devices. It is not a large conference system.

### Playback behavior
- Standalone published films can be played from the library.
- Private room playback uses the film attached to the room. The host controls play, pause, and seek; other members follow the host.
- Public rooms are deliberately excluded from playback.
- Private draft previews are restricted to the signed-in draft owner/admin and are not public catalogue entries.

## 7. Ordered remaining roadmap

1. Complete two-device private playback verification.
2. Complete two-device private call verification and test across different networks.
3. Confirm anonymous guest sign-in configuration and test public-room capacity/join/leave behavior.
4. Run full Android-first Studio upload and playback tests, including the 50 MiB boundary and interrupted upload recovery.
5. Complete account, library, Studio, room, and mobile visual regression checks.
6. Enable leaked-password protection and review remaining Supabase security advisories.
7. Add AI metadata assistance only after selecting a genuinely free, age-appropriate, policy-compliant provider or a local workflow.
8. Consider Drive/OneDrive only after secure OAuth, provider terms, account eligibility, and free-tier limits are confirmed.

## 8. Definition of release readiness

Do not call the project 99% complete until all critical code checks pass and the following user-level tests are recorded:

- [ ] Sign up, confirm email, sign in, sign out, and recover an account.
- [ ] Public guest joins a room without manual account creation; capacity blocks the next join at the configured limit.
- [ ] Private invitation works only for invited members; non-members cannot read private room content.
- [ ] Chat sends, cooldowns, reports, host moderation, and room leave all work.
- [ ] Host and viewer stay synchronized when playing, pausing, and seeking a published film in a private room.
- [ ] Camera/microphone permissions, mute/off behavior, listen-only joining, and remote tiles work across two devices.
- [ ] Studio upload, poster upload, publish, unpublish, delete, and signed playback behave correctly.
- [ ] Public rooms remain chat-only.
- [ ] Mobile and desktop layouts are usable, accessible, and free of blocking errors.
- [ ] Supabase storage/bandwidth quotas and security settings remain within the zero-budget plan.

A successful GitHub Pages workflow proves deployment and static checks only. It does not prove browser playback, camera/microphone access, Realtime behavior, or cross-device compatibility.

## 9. Instructions for every AI coding agent

### Before changing code
1. Read this README fully.
2. Inspect the current branch and repository tree.
3. Fetch the latest version of every file to be changed.
4. Check existing functions, styles, IDs, and behavior before adding anything.
5. Identify the smallest complete next task.
6. If a provider, schema, or product decision is missing, ask the owner or present options before making an irreversible choice.

### While changing code
1. Make focused, minimal changes.
2. Preserve working behavior and the existing visual direction.
3. Use semantic HTML and accessible controls.
4. Handle unsupported browser APIs, denied permissions, and failed network requests.
5. Never expose secrets, private room tokens, or privileged database keys.
6. Never weaken RLS or room authorization to make a demo work.
7. Do not use fake data that could be mistaken for real users, films, or connections.
8. Do not add dependencies without explaining why.
9. Do not overwrite unrelated owner changes.

### After changing code
1. Review the final diff.
2. Run available checks/tests where possible.
3. Verify links, element IDs, and script references.
4. State exactly what changed.
5. State what was tested and what could not be tested.
6. List remaining limitations and the next smallest step.
7. Update this README when architecture, status, setup, or decisions materially change.

**Honesty rule:** A GitHub commit is not a deployment. Never claim the site is live, a database connected, a film uploaded, a room created, or users connected unless that exact behavior was verified.

## 10. Working with the owner

- The owner primarily develops/manages this project from an Android phone.
- Give short, sequential instructions when owner action is needed.
- Prefer making authorized repository changes directly rather than asking the owner to paste large code blocks.
- Never ask the owner to reveal passwords, service-role keys, private tokens, or secrets in chat.
- Explain where configuration values belong and how to store them safely.
- Keep explanations understandable without sacrificing technical accuracy.
- Confirm before introducing a paid service, changing the free product model, or making a major architecture decision.

## 11. Recommended next task

Finish the core release gates before adding optional integrations:

1. Test private synchronized playback with the host and one viewer on separate devices.
2. Test the private call with two devices, then on different networks; document where STUN-only connections fail.
3. Confirm Anonymous Sign-Ins is enabled and test public room joining and capacity enforcement.
4. Test Studio upload, publish/unpublish, poster display, and signed playback on a second signed-out device.
5. Complete Android and desktop visual checks and enable Supabase leaked-password protection.

Google Drive and OneDrive remain future integrations described in `docs/storage-architecture.md`. Do not start OAuth/provider work until the core cinema flows are stable and the zero-budget constraints and account eligibility have been reviewed.

## 12. Definition of success

Movies succeeds when someone can use a phone or computer to browse an authorized film library, join a public or private room, watch the same film in sync with others, and optionally communicate through voice/video—while administrator-uploaded films remain available from cloud storage and the service stays within genuinely free operating limits.


## 13. Development log

> Historical notes below record the project state at the time they were written. Section 5 above is the current source of truth and supersedes older implementation-status statements.


### 2026-11-24 — Local media control reliability

Updated the viewing-room preview and local media handling:

- Added a dedicated, accessible live status label for local media state.
- Added screen-reader status announcements for permission and device errors.
- Added clearer handling for denied permissions, missing devices, and devices that cannot start.
- Updated the UI if a media track ends unexpectedly.
- Kept microphone and camera capture local to the current device; no audio/video is transmitted to other participants.
- Kept the existing no-framework, no-extra-dependency approach.

**Files changed:** `watch.html`, `assets/js/app.js`.

**Verification:** GitHub file updates completed. A live browser test on Android and a second-device test have not yet been performed. Do not treat this as verified group calling.

**Next owner test:** Open the viewing page over HTTPS on Android, try the microphone and camera controls, deny permission once to inspect the error message, then grant permission and confirm the camera preview appears and turns off when requested.

The next engineering decision remains the backend provider and authentication/room-membership design. WebRTC signaling should wait until those foundations are confirmed.


## 14. Development log

### 2026-11-24 — Frontend visual and usability refinement

Refined the existing three-page frontend without introducing a framework or additional dependency.

- Added keyboard-accessible skip links and main-content landmarks.
- Added current-page navigation semantics.
- Refined the shared visual system, page backgrounds, navigation, buttons, panels, empty states, and viewing-room surfaces.
- Improved mobile spacing and touch-control sizing.
- Added sticky desktop navigation, clearer focus states, reduced-motion handling, and more consistent responsive behavior.
- Improved the library's empty-state status so search and category selection do not imply that a populated catalogue exists.

**Files changed:** `index.html`, `library.html`, `watch.html`, `assets/css/style.css`, `assets/js/app.js`.

**Verification:** Changes were committed to GitHub. No live Android/desktop browser visual regression test has been performed in this task. The library remains an empty-state frontend; search and category controls do not query real film records until a backend/catalogue is implemented.

**Next frontend QA:** Open all three pages on a narrow Android screen and a desktop viewport; verify navigation, skip links, dialog close behavior, library status messages, mini-screen toggle, and local camera/microphone controls. Fix any layout issues found before backend integration.


## 15. Development log

### 2026-11-24 — Studio and film-detail frontend pages

Added two frontend-only pages:
- `admin.html`: a Studio dashboard layout with honest placeholder metrics, a local file picker, metadata fields, rights confirmation, and a draft-preview interaction.
- `film.html`: a reusable film-detail layout with poster placeholder, metadata, description, and links to the library and viewing-room preview.
- Extended shared CSS for the Studio and film-detail layouts, including mobile breakpoints.
- Added small browser-side form interactions. File selection is local only; no file is uploaded or persisted.
- Added Studio preview links to the home and library footers.

**Important limitations:** Studio is not protected by authentication or administrator roles. The file picker does not upload to cloud storage. Drafts are not saved. Film details are a neutral template, not a real film record. The viewing room still has no connected playback, room sync, chat, or remote voice/video.

**Verification:** GitHub commits completed for the two new pages and shared assets. No live browser, mobile, or desktop visual test was performed. Review the pages over the deployed preview before beginning backend work.


## 16. Development log

### 2026-11-24 — Room creation and invitation frontend

Added `rooms.html` with:
- A create-room form with room name, public/private access selection, and a future film selector.
- A join-room form for invitation codes.
- Clear private-room access messaging and links to the viewing-room preview.
- Responsive styling and lightweight form feedback.

**Important:** Forms are frontend previews only. They do not create rooms, generate invitation codes, verify codes, authenticate users, or connect participants. Those actions require a secure backend and room membership checks.

**Verification:** Repository files and navigation links were checked after the update. No live browser test was performed.


## Frontend demo interactions

The Rooms and Viewing Room pages include a browser-only prototype to make the frontend testable before backend work begins:

- Create a local room preview and generate a short invitation code.
- Open the room preview or join it by code in the same browser profile.
- Copy the local room URL where browser clipboard permission is available.
- Send and view demo chat messages saved in that browser's local storage.
- Display the selected room name, access mode, and local preview code.

These interactions are not live multi-user features. Local storage is not shared across devices or browser profiles, room codes are not secure invitations, and demo chat is not transmitted to anyone. The camera and microphone controls also remain local device previews only. Do not present any of these as connected services.


## Local cinema player prototype

The Viewing Room includes a browser-based local video player prototype:

- Select a video from the current device (browser-supported formats such as MP4 or WebM).
- Play and pause, seek, view elapsed/total time, mute, adjust volume, change playback speed, and use fullscreen.
- Optionally add a WebVTT (.vtt) subtitle file.
- Selected files use temporary browser object URLs and are released when the page is closed.

**Limitations:** This does not upload the video, make it available to another viewer, create a persistent catalogue entry, or synchronize playback across a room. Browser codec support varies by device. No sample film or copyrighted media is bundled with the project.


## Studio catalogue management preview

The Studio page now supports a browser-local catalogue workflow:

- Save film metadata as a draft preview after selecting a local video and confirming sharing rights.
- Search entries by title, category, or description and filter by draft/published-preview status.
- Edit metadata, move an entry between draft and published-preview states, or delete an entry.
- View draft and published-preview counts.

**Important limitations:** Catalogue metadata is stored in this browser's local storage only. The selected video file itself is not uploaded, copied into persistent storage, or retained by the catalogue. A "Published preview" is only a local interface state; it does not publish a film to the public library or make it available to other devices. The Studio page is still not authenticated or protected by administrator roles. Storage and active-room metrics remain unavailable until backend services are connected.

**Verification:** The JavaScript syntax and expected interface hooks were checked after the GitHub updates. A live Android/desktop browser test, storage quota test, and cross-device test have not been performed.


## Library and film detail frontend connection

The Explore library and film detail page now read the Studio catalogue's browser-local entries:

- Entries marked "Published preview" appear as responsive film cards.
- Search matches title, category, and description; category chips filter the same entries.
- Each card opens a film detail URL with its catalogue ID.
- Film details display the saved title, category, description, and selected filename.
- The viewing-room preview receives the selected film title from the film detail link.

**Limitations:** This is a same-browser preview connection using local storage. It does not publish films to other users, provide real poster uploads, or store playable video files. The viewing-room player still requires a local file selection; the catalogue's filename is metadata only. Real shared catalogue and cloud playback require backend storage and database integration.

**Verification:** JavaScript syntax and interface hooks were checked after the changes. No live browser test or cross-device test was performed.

## 17. Development log

### 2026-11-24 — Navigation consistency and mobile usability

- Standardized the main navigation destinations across the film, rooms, viewing-room, and Studio pages.
- Added the missing About and How it works destinations where appropriate.
- Marked the Rooms destination as the current section on the viewing-room page and preserved the Studio current-page state.
- Changed narrow-screen navigation to a horizontally scrollable row so links remain readable instead of being compressed.
- Kept the navigation keyboard reachable and retained semantic navigation labels and current-page attributes.

**Files changed:** `film.html`, `rooms.html`, `watch.html`, `admin.html`, `assets/css/style.css`.

**Verification:** Static repository checks are required after the update. No live Android browser or touch-device visual test has been performed.

## 18. Studio poster selection preview

The Studio form now allows an optional poster image alongside a selected video:

- Accepts JPG, PNG, and WebP images up to 8 MB before browser-side compression.
- Resizes artwork to a maximum of 640 × 900 pixels and compresses it to JPEG for a smaller local preview.
- Shows the selected poster before saving and preserves it when editing an entry.
- Displays saved poster artwork in Studio catalogue cards, Explore film cards, and film detail pages.
- Falls back to the generated title artwork when no poster is selected.

**Important limitations:** Posters are compressed into browser local storage with the catalogue metadata. They are not uploaded or shared between devices. Browser storage can fill up, in which case the entry may not save. Video files remain on the selecting device and are not uploaded. The poster selection limit is not a cloud upload limit.

**Verification:** JavaScript syntax and static interface hooks were checked. Image compression, browser storage capacity, and visual rendering still need a live Android browser test.


## 19. Studio video-file preparation preview

The Studio video picker now performs a local file check before a draft can be prepared:

- Recognizes common video filename extensions: MP4, M4V, WebM, Ogg/OGV, and MOV. MP4 and WebM are the preferred initial formats; codec support still varies by browser and device.
- Rejects unrecognized extensions and files explicitly identified by the browser as non-video.
- Displays the selected filename, file size, reported MIME type, duration, and video dimensions when the browser can read them.
- Uses a temporary object URL only to inspect video metadata, then revokes it after inspection, on replacement, or when leaving the page.
- Stores available metadata with the local catalogue entry so it can be shown in Studio.
- Shows a clear message when metadata cannot be read. A successful metadata check does not guarantee that the entire film will play correctly.

**Important limitations:** This is local file preparation, not an upload. The selected video remains on the current device and is not copied into local storage or cloud storage. No upload progress is displayed because no upload service is connected. There is no assumed maximum video size; a real limit must come from the selected storage provider and be enforced by the backend. The Studio page is still an unsecured frontend preview.

**Verification:** Static checks should cover JavaScript syntax, file-type validation, metadata event handling, temporary object-URL cleanup, and catalogue field rendering. A real Android browser test with multiple sample formats and large files has not yet been performed.


## 20. Studio local video playback check

The Studio file picker now provides a browser video player for the currently selected file:

- Shows a local preview with native playback controls after a recognized video file is selected.
- Lets the Studio operator manually test picture and audio before saving the catalogue draft.
- Reports when playback starts or when the browser cannot decode the selected file, with a practical format suggestion.
- Keeps the selected file in a temporary browser object URL; the URL is released when another file is selected, the editor is reset, an existing entry is opened for editing, or the page is closed.
- The player is hidden when no new file is selected. Editing an existing catalogue entry does not imply that its original video file is available.

**Important limitations:** The preview plays only on the current device. It does not upload, publish, stream to a room, or share the film with other viewers. Playback success on one browser/device does not guarantee playback on every device. The video file itself is still not saved in the local catalogue or cloud storage.

**Verification:** JavaScript syntax and static hooks for the preview player, playback/error feedback, and object-URL cleanup should be checked. Actual playback, sound, and mobile-browser behavior still require testing on an Android device with sample files.


## 21. Development log

### 2026-11-24 — Cloud storage provider research and architecture

Added `docs/storage-architecture.md` with:
- A current official-source comparison of Cloudflare R2, Supabase Storage, Firebase Cloud Storage, and Backblaze B2 free/entry-level allowances.
- A provider-independent object-storage architecture for secure uploads and private playback.
- Upload authorization, quota safeguards, byte-range playback, CORS, and Android format-testing requirements.
- A conditional R2 implementation outline, clearly marked as awaiting owner approval.

**Decision status:** Cloudflare R2 is the leading candidate, not an approved or connected provider. No account was created, no credentials were added, and no upload code was implemented. Supabase for Movies is also unconfirmed and must not be confused with the separate LearnHoliday project.

**Verification:** Research was checked against official pricing/product documentation on 2026-11-24. GitHub documentation update completed. No live storage, upload, playback, or account-eligibility test was performed.

**Next owner decision:** Confirm whether Cloudflare R2 is acceptable as the leading candidate. Do not add a paid plan or payment method for this zero-budget project.


## 22. Development log

### 2026-11-24 — Multi-provider cloud storage approved

The owner approved a multi-provider storage design:
- Google Drive is the first integration.
- Microsoft OneDrive is the second integration.
- Future providers can be added through a common storage adapter.
- The Studio will eventually show connected accounts, connection health, stored films, and disconnect/reconnect controls.

**Security direction:** Use official OAuth flows, minimum permissions, server-side encrypted token storage, and a server-controlled playback authorization layer. Never expose refresh tokens, client secrets, or temporary download URLs in frontend code or logs.

**Important limitations:** Personal Drive/OneDrive storage is not unlimited public streaming infrastructure. Provider terms, download quotas, throttling, range support, simultaneous-viewer behavior, account eligibility, and OAuth verification must be checked before launch. No accounts were connected and no OAuth credentials were created in this task.

**Files changed:** `docs/storage-architecture.md`, `README.md`.

**Verification:** GitHub documentation updates completed and fetched back for confirmation. No OAuth flow, upload, cloud account connection, or playback was tested.

**Next task:** Design the backend connection records and secure Google Drive OAuth callback flow, then implement OneDrive using the same adapter contract.


## Current private video storage status (2026-11-24)

- Movies uses the Supabase project `whyguixombtnvfullffz` for its current backend.
- A private `film-videos` Storage bucket is configured; public access is disabled.
- Upload access is restricted by Storage RLS policies to verified administrators and their own user-ID folder.
- Studio supports a separate draft-save step followed by a resumable TUS video upload with progress feedback.
- The current per-file ceiling is 50 MiB, matching the Supabase Free-plan maximum. The project-wide Free storage allowance is limited (currently 1 GB); storage and egress are not unlimited.
- Uploads remain private. Public playback, publishing, transcoding, and CDN-scale streaming are not implemented.
- End-to-end upload must still be tested using a small authorized video on the live site before this feature is considered verified.
- Google Drive and OneDrive remain future integrations, not connected providers.


## Current publishing and playback status (2026-11-26)

- [x] Admin-only publishing controls for uploaded film drafts.
- [x] Public catalogue reads only rows where `films.published = true`.
- [x] Uploaded videos remain in the private `film-videos` bucket; the bucket is not made public.
- [x] Public playback uses the `get-film-playback` Edge Function. It checks that the film is published, then creates a 6-hour signed URL.
- [x] Studio can publish or unpublish a film. Unpublished drafts remain private; deleting a draft also removes its linked catalogue record and stored video.
- [ ] End-to-end public playback test from a second, signed-out device is still required.
- [ ] Poster cloud storage, byte-range/CDN performance, and room-synchronized playback are not included in this milestone.

**Publishing reminder:** Only publish films you own or have permission to distribute. Signed URLs expire after 6 hours; reopening the film requests a fresh link. Supabase Free storage and bandwidth are limited, so this is not unlimited streaming.


### 2026-12-02 — Viewing-room reliability and release checks

- Reused one Supabase browser client across room navigation, chat, private calling, and private playback to avoid multiple Auth clients competing over the same browser session.
- Corrected the microphone status message so it accurately explains that audio is shared with private-call members only while the user is in a private call.
- Expanded the Pages workflow validator to check unique HTML IDs and critical privacy boundaries: public rooms remain chat-only, private call/playback code checks private membership, the private call uses a private Realtime channel, the upload limit remains 50 MiB, and privileged service-role secrets stay out of browser JavaScript.
- Verified the database's anon role has SELECT only on published films and no table write access; anonymous Auth users still use the authenticated role.
- Confirmed the video and poster buckets are private and their configured size/type limits match the frontend.
- Confirmed the Supabase project is healthy and the current database contains one regular user and zero anonymous users. Public guest joining therefore remains untested until Anonymous Sign-Ins is enabled in Auth settings.
- Supabase Security Advisor still reports the intentional authenticated SECURITY DEFINER helpers used by RLS, room counts, and heartbeat cleanup; their definitions use an empty search path and validate the current user's identity. The user_roles table intentionally has no client-facing policies.
- Cross-device playback, WebRTC calling, guest joining, and signed-out Studio playback remain real-device release gates. STUN-only calling cannot guarantee connectivity on every network.


### 2026-12-02 — Release validator strengthened

- Extended `scripts/validate-site.py` to validate local HTML, CSS, and JavaScript references, duplicate HTML IDs, and JavaScript syntax with Node.
- Added explicit source checks for public-room playback separation, private room membership checks, private Realtime signalling, the 50 MiB Studio upload ceiling, and browser key separation.
- Corrected the validator to check the actual room-access logic rather than assuming a particular implementation expression.
- Confirmed Supabase `film-videos` and `film-posters` buckets are private; their file-size and MIME-type restrictions match the Studio UI.
- Confirmed the `realtime.messages` policies allow private call broadcasts only for authenticated members of an open private room whose topic matches that room.
- GitHub Actions validation and GitHub Pages deployment passed for commit `229d843fa246e574bfcafad9361f93e4807237ed`.

**Still not verified:** actual two-device WebRTC calling, guest sign-in, full end-to-end uploads/playback, and Android browser behavior. The validator checks source-level safeguards; it does not replace real browser tests.


### 2026-12-02 — Camera and microphone handler consolidation

- Found a duplicate-handler defect: the viewing room loaded both `app.js` and `local-media.js`, and both scripts registered camera/microphone click handlers.
- Removed the obsolete local-only camera/microphone implementation from `app.js`. `local-media.js` is now the single owner of device permission requests, track state, and private-call media updates.
- Updated the viewing-room cache version and extended the release validator to prevent the duplicate handlers from returning.
- This removes duplicate device requests in the code path; a real permission and two-device call test is still required to confirm browser behavior.


### 2026-12-02 — Viewing-room event-handler cleanup

- A second duplicate was found in the old shared script: the mini-screen toggle was also registered in both `app.js` and `local-media.js`.
- Removed the obsolete mini-screen listener from `app.js`; `local-media.js` now exclusively owns camera, microphone, and mini-screen controls in the viewing room.
- Updated the script cache version and strengthened CI to prevent these duplicate handlers from returning.


### 2026-12-02 — Studio upload preflight hardening

- Rejects empty or unreadable video files before starting a cloud upload.
- Validates that the configured Supabase project endpoint is HTTPS and uses the expected Supabase hostname before deriving the resumable storage endpoint.
- Keeps the existing 50 MiB cap and bounded TUS retry schedule; no storage-limit bypass or paid dependency was added.
- Expanded CI checks to protect the new upload preflight and retry safeguards.

**Verification:** GitHub Actions validates JavaScript syntax and the new source safeguards. Real upload/recovery and Android browser behavior still require a live device test.



### 2026-12-02 — Final security and release hardening

- GitHub Pages deployment succeeded after replacing the custom Pages artifact name with the standard artifact naming expected by the official deployment action.
- Audited the live Supabase project: all 11 public application tables have RLS enabled; film video, poster, and profile avatar buckets are private; video/poster MIME and file-size limits match the frontend.
- Found that the `authenticated` role had direct table privileges on `public.user_roles`, including `TRUNCATE`, which bypasses row-level policies. Revoked all direct table privileges from both `anon` and `authenticated`. Verified those roles no longer have SELECT or TRUNCATE, while authenticated users can still call the narrowly scoped `is_admin()` function.
- Recorded the database change in `supabase/migrations/20261202195617_revoke_client_access_to_user_roles.sql`.
- Corrected the storage architecture document so it reflects current private poster/video storage, published catalogue playback, six-hour signed playback links, and private-room synchronized playback.
- Expanded the CI validator to guard guest sign-in fallback, hashed private invitations, public-room no-film behavior, the four-device private-call limit, and the admin-role table privilege migration.

**Still required before calling the product 99% complete:** enable and test anonymous guest sign-in in Supabase Auth, complete a real Studio upload/publish/playback pass from a separate browser, and run the private call/playback on two devices. The current WebRTC setup uses STUN only and cannot guarantee connection on every network. These checks require live browser/device behavior and cannot be certified by static validation alone.


### 2026-12-04 — Living world atmosphere

- Added a shared atmosphere layer to all MOVIES destinations: slow cloud drift, soft sunlight, distant bird silhouettes, and wind moving the foreground grass.
- Sky lighting responds to the visitor's device-local time (dawn, daytime, golden hour, dusk, and night) without requesting location or sending time data anywhere.
- The homepage's existing scene interaction now gently increases the breeze and environmental motion while active.
- Motion remains lightweight and respects the device's reduced-motion accessibility setting.
- Corrected the Pages workflow to use the standard Pages artifact name expected by the deployment action after the previous custom-name attempt uploaded an artifact that the deploy step could not find.

**Verification:** CI checks JavaScript syntax, required atmosphere hooks, and static safeguards. Actual visual quality and smoothness still require an Android browser check; these layers are atmospheric CSS, not photorealistic 3D terrain or a full 3D simulation.


### 2026-12-04 — Destination landscapes and touch depth

- Added a shared distant horizon and terrain layer to the atmosphere on every page.
- Gave Explore, Plaza, Cinema, and Studio distinct natural landscape treatments while keeping the same shared sky and navigation world.
- Kept the added layers decorative, non-interactive, and lightweight; the homepage parallax remains limited to the actual homepage landscape.
- Extended CI to check that destination horizon and terrain layers remain connected.
- Updated all eight pages to load the current atmosphere script.

**Verification:** GitHub Actions checks the source, references, and JavaScript syntax. This remains layered CSS scenery rather than a full 3D globe. Android visual inspection and real user-flow tests are still required.


## 2026-12-04 — Studio preview reliability

- Studio now derives a browser preview MIME type from supported file extensions when Android or another browser supplies an empty or generic `File.type` value.
- Local video preview captures duration and frame dimensions after the browser loads metadata, allowing draft records and the local readiness checker to use those values.
- Preview errors are shown as local-preview limitations; they do not automatically block a supported file from being uploaded.
- The browser still needs to support the selected codec/container to play the local preview. A successful upload is not proof that a published film can be played by viewers.
- Automated validation now checks the MIME fallback and metadata capture code. Real Studio upload → publish → playback still requires a real signed-in admin test.


### 2026-12-04 — Interactive 3D Earth on the home page

- Added `assets/js/earth-globe.js` (ES module) and an import map in `index.html` that pins Three.js `0.160.0` from jsDelivr. Textures come from `three-globe@2.31.0` (`earth-day.jpg` 245 KB, `earth-night.jpg` 715 KB).
- Day/night shading is computed from the device clock (no location access, no network request). Rendering pauses when the globe is off screen or the tab is hidden; pixel ratio is capped at 2; reduced-motion disables auto-rotation and the fly-to animation.
- Pins are real links (keyboard and screen-reader reachable). A vertical swipe over the globe still scrolls the page.
- `scripts/validate-site.py` now checks that the container and the pinned import map exist.
- **Not verified:** rendering, performance on low-end Android phones, and texture loading, because the CDN was not reachable from the build sandbox. Needs an owner test on a real device. No SRI hashes were added (files could not be fetched to compute them).
