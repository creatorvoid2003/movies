#!/usr/bin/env python3
"""Validate local site assets, page IDs, JavaScript syntax, and key privacy guards."""
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import sys
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]


class PageParser(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.errors = []
        self.ids = set()
        self.script_sources = set()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script" and values.get("src"):
            source = values["src"]
            if source in self.script_sources:
                self.errors.append(f"{self.page.relative_to(ROOT)}: duplicate script source={source}")
            self.script_sources.add(source)

        element_id = values.get("id")
        if element_id:
            if element_id in self.ids:
                self.errors.append(f"{self.page.relative_to(ROOT)}: duplicate id={element_id}")
            self.ids.add(element_id)

        for attribute in ("src", "href"):
            value = values.get(attribute)
            if not value:
                continue
            parsed = urlsplit(value)
            path = parsed.path
            if not path or parsed.scheme or path.startswith("//"):
                continue
            suffix = Path(path).suffix.lower()
            if suffix not in {".html", ".css", ".js"}:
                continue
            if path.startswith("/"):
                target = (ROOT / path.lstrip("/")).resolve()
            else:
                target = (self.page.parent / path).resolve()
            if ROOT not in target.parents and target != ROOT:
                self.errors.append(f"{self.page.relative_to(ROOT)}: asset escapes repository: {value}")
            elif not target.is_file():
                self.errors.append(f"{self.page.relative_to(ROOT)}: missing {attribute}={value}")


def require(source, needle, label, failures):
    if needle not in source:
        failures.append(f"Missing required safeguard: {label} ({needle})")


def main():
    failures = []
    html_files = sorted(ROOT.glob("*.html"))
    for page in html_files:
        parser = PageParser(page)
        parser.feed(page.read_text(encoding="utf-8"))
        failures.extend(parser.errors)

    js_files = sorted((ROOT / "assets" / "js").rglob("*.js"))
    for script in js_files:
        result = subprocess.run(
            ["node", "--check", str(script)],
            capture_output=True,
            text=True,
        )
        if result.returncode:
            failures.append(f"{script.relative_to(ROOT)}: JavaScript syntax check failed\n{result.stderr}")

    def read(relative):
        path = ROOT / relative
        if not path.is_file():
            failures.append(f"Required source file is missing: {relative}")
            return ""
        return path.read_text(encoding="utf-8")

    rooms = read("assets/js/room-chat.js")
    call = read("assets/js/private-room-call.js")
    playback = read("assets/js/private-room-playback.js")
    upload = read("assets/js/studio-upload.js")
    catalog = read("assets/js/studio-catalog.js")
    config = read("assets/js/supabase-config.js")
    watch = read("watch.html")
    home = read("index.html")
    motion = read("assets/js/motion.js")
    world_css = read("assets/css/style.css")
    role_hardening = read("supabase/migrations/20261202195617_revoke_client_access_to_user_roles.sql")

    require(rooms, 'document.body.classList.add("public-room-mode")', "public room mode is explicit", failures)
    require(rooms, 'document.querySelector(".cinema-player")?.setAttribute("hidden", "")', "public room playback UI is hidden", failures)
    require(rooms, '["public","private"].includes(room.visibility)', "room access type is explicitly validated", failures)
    require(rooms, "client.auth.signInAnonymously(", "public-room guest sign-in fallback exists", failures)
    require(rooms, 'const filmId = visibility === "private" ? (filmSelect.value || null) : null;', "public rooms cannot be linked to a film", failures)
    require(rooms, "roomPayload.invite_code_hash = await hashInviteCode(inviteCode);", "private room invitations are stored as hashes", failures)
    require(call, 'channel("movies-private:" + roomId', "private call uses room-scoped signalling", failures)
    app = read("assets/js/app.js")
    local_media = read("assets/js/local-media.js")
    if any(token in app for token in ('getElementById("toggle-microphone")', 'getElementById("toggle-camera")', 'getElementById("toggle-mini-screens")')):
        failures.append("Legacy duplicate camera, microphone, or mini-screen handlers must stay out of app.js; local-media.js owns those controls.")
    require(local_media, 'getElementById("toggle-microphone")', "local media module owns microphone controls", failures)
    require(local_media, 'getElementById("toggle-camera")', "local media module owns camera controls", failures)
    require(call, 'config: { private: true', "private call Realtime channel is private", failures)
    require(call, 'room.visibility !== "private"', "private call verifies private-room visibility", failures)
    require(call, 'client.from("room_members")', "private call checks room membership", failures)
    require(call, "const maxCallParticipants = 4;", "private call device limit is explicit", failures)
    require(playback, 'room.visibility !== "private"', "synced playback is restricted to private rooms", failures)
    require(playback, 'client.from("room_members")', "synced playback checks room membership", failures)
    require(role_hardening, "REVOKE ALL PRIVILEGES ON TABLE public.user_roles FROM anon, authenticated;", "admin role table has no browser-role table privileges", failures)
    require(upload, 'const MAX_BYTES = 50 * 1024 * 1024', "Studio upload ceiling is enforced", failures)
    require(upload, 'const BUCKET = "film-videos"', "Studio uploads target the private video bucket", failures)
    require(upload, "file.size <= 0", "empty video files are rejected", failures)
    require(catalog, "VIDEO_MIME_BY_EXTENSION", "Studio local preview supports extension-based MIME fallback", failures)
    require(catalog, "player.onloadedmetadata", "Studio captures video duration and dimensions from preview metadata", failures)
    require(catalog, "window.moviesStudioSelectedMetadata = {", "Studio stores selected video metadata for draft records", failures)
    require(upload, 'projectUrl.protocol !== "https:"', "Studio upload endpoint requires HTTPS", failures)
    require(upload, '!/^[a-z0-9-]+\\.supabase\\.co$/i.test(projectUrl.hostname)', "Studio upload hostname is validated", failures)
    require(upload, 'retryDelays: [0, 3000, 5000, 10000, 20000]', "resumable uploads use bounded retry delays", failures)
    require(config, "publishableKey", "browser config uses a publishable key", failures)
    require(home, 'class="hero hero-home earth-world"', "homepage uses the natural Earth landscape", failures)
    require(home, 'id="earth-globe"', "homepage has the 3D Earth container (CSS landscape stays as the fallback)", failures)
    require(home, 'type="importmap"', "Three.js is mapped from a pinned CDN version", failures)
    if "anime-sky" in home or "anime-petal" in home:
        failures.append("Homepage must not reintroduce the superseded anime sky or floating petals.")
    require(motion, 'document.querySelector(".earth-world")', "natural landscape interaction is connected", failures)
    require(world_css, "EARTHSCAPE PASS", "natural destination environments are defined", failures)
    require(motion, "living-atmosphere", "shared living atmosphere is installed on every page", failures);
    require(motion, "setDayPhase", "local-time sky cycle is connected without location access", failures);
    require(motion, 'landscape.addEventListener("pointermove"', "landscape responds to pointer and touch movement", failures)
    require(motion, '"--parallax-x"', "landscape parallax uses layered depth values", failures)
    require(world_css, "TOUCH-RESPONSIVE LANDSCAPE", "touch-responsive depth styles are present", failures)
    require(motion, 'className = "living-horizon"', "destination horizon layer is installed", failures)
    require(motion, 'className = "living-terrain"', "destination terrain layer is installed", failures)
    require(world_css, "DESTINATION HORIZONS", "distinct natural destination landscapes are styled", failures)
    require(world_css, "LIVING WORLD PASS", "cloud, sun, bird, and wind motion styles are present", failures);
    if "service_role" in config.lower():
        failures.append("A service-role key or marker must never appear in browser configuration.")
    if "private-room-call.js" not in watch or "private-room-playback.js" not in watch:
        failures.append("Viewing room must load both private call and private playback modules.")

    if failures:
        print("\n".join(failures), file=sys.stderr)
        return 1

    print(f"PASS: checked {len(html_files)} HTML pages and {len(js_files)} JavaScript files.")
    print("PASS: local HTML, CSS, and JavaScript references resolve; page IDs are unique.")
    print("PASS: guest entry, room privacy, hashed invitations, private-call limit, and admin-role table hardening were verified.")
    print("PASS: private-room signalling, membership checks, public playback separation, and upload limit were verified.")
    print("PASS: browser configuration contains no service-role secret marker.")
    print("PASS: Studio upload preflight, HTTPS endpoint, and bounded resumable retries were verified.")
    print("PASS: duplicate script imports are rejected and the natural Earth scene is kept in place.")
    print("PASS: shared atmosphere, local-time lighting, cloud drift, birds, and wind layers are present.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
