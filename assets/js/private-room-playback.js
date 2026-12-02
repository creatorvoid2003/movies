/* Host-controlled playback synchronization for private rooms only. */
(() => {
  const params = new URLSearchParams(window.location.search);
  const roomId = params.get("room");
  const config = window.MOVIES_SUPABASE_CONFIG;
  if (!roomId || !config || !window.supabase) return;

  const video = document.getElementById("cinema-video");
  const feedback = document.getElementById("cinema-player-feedback");
  if (!video || !feedback) return;

  let started = false;
  let client = null;
  let channel = null;
  let user = null;
  let isHost = false;
  let latestState = null;
  let saving = false;
  let lastSavedAt = 0;
  let unlockButton = null;

  const message = (value) => { feedback.textContent = value; };
  const lockRoomSourceControls = () => {
    ["cinema-file", "subtitle-file", "cinema-speed"].forEach((id) => {
      const control = document.getElementById(id);
      if (control) control.disabled = true;
    });
    document.querySelector('label[for="cinema-file"]')?.setAttribute("hidden", "");
    document.querySelector('label[for="subtitle-file"]')?.setAttribute("hidden", "");
  };
  const lockViewerControls = () => {
    if (isHost) return;
    ["cinema-play", "cinema-progress", "cinema-speed", "cinema-file", "subtitle-file"].forEach((id) => {
      const control = document.getElementById(id);
      if (control) control.disabled = true;
    });
  };

  const ensureUnlockButton = () => {
    if (unlockButton) return unlockButton;
    unlockButton = document.createElement("button");
    unlockButton.type = "button";
    unlockButton.className = "button button-small";
    unlockButton.textContent = "Enable synced playback";
    unlockButton.hidden = true;
    feedback.insertAdjacentElement("afterend", unlockButton);
    unlockButton.addEventListener("click", async () => {
      if (!latestState?.is_playing) {
        unlockButton.hidden = true;
        return;
      }
      try {
        await video.play();
        unlockButton.hidden = true;
        message("Playback enabled. The host controls the shared film.");
      } catch (_) {
        message("Your browser has not started the film yet. Try the enable button again.");
      }
    });
    return unlockButton;
  };

  const applyLatestState = () => {
    if (isHost || !latestState || video.readyState < 1) return;
    const target = Math.max(0, Number(latestState.position_seconds) || 0);
    if (Number.isFinite(video.duration) && video.duration > 0 && Math.abs(video.currentTime - target) > 1.25) {
      try { video.currentTime = Math.min(target, video.duration); } catch (_) {}
    }
    if (latestState.is_playing) {
      if (video.paused) {
        video.play().then(() => {
          if (unlockButton) unlockButton.hidden = true;
        }).catch(() => {
          ensureUnlockButton().hidden = false;
          message("The host has started the film. Tap Enable synced playback once to allow your browser to play it.");
        });
      }
    } else {
      if (!video.paused) video.pause();
      if (unlockButton) unlockButton.hidden = true;
    }
  };

  const receiveState = (row) => {
    if (!row) return;
    if (isHost && row.updated_by === user.id) return;
    const incomingTime = Date.parse(row.updated_at) || 0;
    const currentTime = latestState ? (Date.parse(latestState.updated_at) || 0) : -1;
    if (incomingTime < currentTime) return;
    latestState = row;
    applyLatestState();
  };

  const persistHostState = async (force = false) => {
    if (!isHost || !user || !channel || video.readyState < 1) return;
    const now = Date.now();
    if (!force && now - lastSavedAt < 5000) return;
    if (saving) return;
    saving = true;
    try {
      const { error } = await client.from("room_playback_state").upsert({
        room_id: roomId,
        position_seconds: Math.max(0, Number(video.currentTime) || 0),
        is_playing: !video.paused && !video.ended,
        updated_by: user.id,
        updated_at: new Date().toISOString()
      }, { onConflict: "room_id" });
      if (error) throw error;
      lastSavedAt = Date.now();
    } catch (error) {
      message("Playback sync could not save: " + (error.message || "check your connection."));
    } finally {
      saving = false;
    }
  };

  const initialize = async () => {
    if (started) return;
    started = true;
    try {
      client = window.moviesSupabase || window.supabase.createClient(config.url, config.publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      window.moviesSupabase = client;
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError || !userData?.user) throw new Error("Your room session could not be verified.");
      user = userData.user;

      const { data: room, error: roomError } = await client.from("rooms")
        .select("id,host_id,film_id,visibility,status")
        .eq("id", roomId).maybeSingle();
      if (roomError || !room || room.visibility !== "private" || room.status !== "open") return;

      const { data: membership, error: membershipError } = await client.from("room_members")
        .select("room_id").eq("room_id", roomId).eq("user_id", user.id).maybeSingle();
      if (membershipError || !membership) throw new Error("Private room membership could not be verified.");

      if (!room.film_id) {
        message("This private room has no published film attached. Create a room with a film selected to synchronize playback.");
        return;
      }
      const selectedFilmId = params.get("film");
      if (selectedFilmId !== room.film_id) {
        message("This room's film link does not match its selected film. Reopen the invitation link from the Rooms page.");
        return;
      }

      isHost = room.host_id === user.id;
      lockRoomSourceControls();
      video.addEventListener("loadedmetadata", lockRoomSourceControls);
      video.addEventListener("canplay", lockRoomSourceControls);
      if (isHost) {
        message("You control the shared film. Play, pause, or seek to synchronize everyone in this private room.");
        video.addEventListener("play", () => persistHostState(true));
        video.addEventListener("pause", () => persistHostState(true));
        video.addEventListener("seeked", () => persistHostState(true));
        video.addEventListener("timeupdate", () => persistHostState(false));
      } else {
        message("Following the room host's playback. Volume and mute controls remain personal to your device.");
        lockViewerControls();
        video.addEventListener("loadedmetadata", lockViewerControls);
        video.addEventListener("canplay", lockViewerControls);
      }

      channel = client.channel("movies-playback:" + roomId)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "room_playback_state",
          filter: "room_id=eq." + roomId
        }, (payload) => receiveState(payload.new))
        .subscribe((state) => {
          if (state === "SUBSCRIBED") {
            client.from("room_playback_state").select("*").eq("room_id", roomId).maybeSingle()
              .then(({ data, error }) => {
                if (error) message("Playback state could not be loaded. The host can still control the film.");
                else if (data) receiveState(data);
                else if (!isHost) message("Waiting for the host to start the film.");
              });
          } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
            message("Live playback sync is temporarily unavailable. Check your room connection.");
          }
        });

      if (!isHost) applyLatestState();
    } catch (error) {
      message(error.message || "Private playback synchronization could not start.");
    }
  };

  video.addEventListener("loadedmetadata", applyLatestState);
  if (document.body.classList.contains("private-room-mode")) initialize();
  else window.addEventListener("movies:private-room-ready", initialize, { once: true });

  window.addEventListener("pagehide", () => {
    if (channel && client) client.removeChannel(channel);
  });
})();
