/* Authenticated public rooms and live room chat. */
window.MOVIES_ROOM_BACKEND = true;
(() => {
  const config = window.MOVIES_SUPABASE_CONFIG;
  if (!config || !window.supabase) return;
  const client = window.moviesSupabase || window.supabase.createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.moviesSupabase = client;
  const $ = (id) => document.getElementById(id);
  const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  const roomForm = $("create-room-form");
  const joinForm = $("join-room-form");
  const setText = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  const makeInviteCode = () => {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  };
  const hashInviteCode = async (code) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  const readInviteCode = (value) => {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const parsed = new URL(raw, window.location.href);
      const fragment = new URLSearchParams(parsed.hash.replace(/^#/, ""));
      return fragment.get("invite") || parsed.searchParams.get("invite") || "";
    } catch { return ""; }
  };
  let guestSignInPromise = null;
  const getUser = async () => {
    // getUser() returns AuthSessionMissingError when a visitor has no session.
    // Read the optional session first so a first-time guest can reach anonymous sign-in.
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (sessionData.session?.user) return sessionData.session.user;

    // The room directory and create form can request identity at the same time.
    // Share one in-flight anonymous sign-in to avoid duplicate auth requests.
    if (!guestSignInPromise) {
      guestSignInPromise = client.auth.signInAnonymously({
        options: { data: { display_name: "Guest" } }
      }).then(({ data, error }) => {
        if (error) throw new Error("Guest sign-in failed: " + error.message);
        if (!data?.user) throw new Error("Guest sign-in completed without returning a user.");
        return data.user;
      }).finally(() => {
        guestSignInPromise = null;
      });
    }
    return guestSignInPromise;
  };

  if (roomForm) {
    const filmSelect = $("new-room-film");
    const feedback = $("create-room-feedback");
    const openLink = $("open-created-room");
    const copyButton = $("copy-created-code");
    const accessSelect = $("new-room-access");
    const filmLabel = filmSelect?.closest("label");
    const syncFilmField = () => {
      const privateRoom = accessSelect?.value === "private";
      if (filmLabel) filmLabel.hidden = !privateRoom;
      if (!privateRoom && filmSelect) filmSelect.value = "";
    };
    accessSelect?.addEventListener("change", syncFilmField);
    syncFilmField();
    let latestInvite = "";
    const loadFilms = async () => {
      const { data, error } = await client.from("films").select("id,title").eq("published", true).order("title");
      if (error) { feedback.textContent = "Published films could not be loaded. You can still create a room without a film."; return; }
      filmSelect.replaceChildren(new Option("No film selected", ""));
      (data || []).forEach((film) => filmSelect.add(new Option(film.title, film.id)));
    };
    loadFilms();

    roomForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = roomForm.querySelector('button[type="submit"]');
      button.disabled = true;
      feedback.textContent = "Creating your room…";
      try {
        const user = await getUser();
        const name = $("new-room-name").value.trim();
        if (name.length < 2) throw new Error("Enter a room name with at least 2 characters.");
        const maxMembers = Number($("new-room-limit")?.value || 20);
        const visibility = $("new-room-access")?.value === "private" ? "private" : "public";
        const filmId = visibility === "private" ? (filmSelect.value || null) : null;
        const inviteCode = visibility === "private" ? makeInviteCode() : "";
        const roomPayload = { host_id: user.id, name, visibility, film_id: filmId, max_members: maxMembers };
        if (inviteCode) roomPayload.invite_code_hash = await hashInviteCode(inviteCode);
        const { data, error } = await client.from("rooms")
          .insert(roomPayload)
          .select("id,name,film_id").single();
        if (error) throw error;
        const inviteUrl = new URL("watch.html?room=" + data.id + (data.film_id ? "&film=" + data.film_id : ""), window.location.href);
        if (inviteCode) inviteUrl.hash = "invite=" + encodeURIComponent(inviteCode);
        latestInvite = inviteUrl.href;
        openLink.href = latestInvite;
        openLink.textContent = visibility === "private" ? "Open private room →" : "Open public room →";
        openLink.hidden = false;
        copyButton.hidden = false;
        feedback.textContent = visibility === "private"
          ? "Private room created. Share its invitation link only with people you want to let in."
          : "Public room created. Anyone with the link can join until the room is full.";
      } catch (error) {
        feedback.textContent = error.message || "The room could not be created.";
      } finally {
        button.disabled = false;
      }
    });
    copyButton?.addEventListener("click", async () => {
      if (!latestInvite) return;
      try { await navigator.clipboard.writeText(latestInvite); feedback.textContent = "Room link copied."; }
      catch { feedback.textContent = "Copy is unavailable. Open the room, then copy its address from your browser."; }
    });
  }

  if (joinForm) {
    joinForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = joinForm.querySelector('button[type="submit"]');
      const feedback = $("join-room-feedback");
      button.disabled = true;
      try {
        await getUser();
        const entered = $("room-invite-code").value.trim();
        const inviteCode = readInviteCode(entered) || (isUuid(entered) ? "" : entered);
        if (inviteCode) {
          const { data, error } = await client.rpc("join_private_room", { p_invite_code: inviteCode });
          if (error) throw error;
          const joined = Array.isArray(data) ? data[0] : data;
          if (!joined?.joined_room_id) throw new Error("That private invitation could not be verified.");
          window.location.href = "watch.html?room=" + encodeURIComponent(joined.joined_room_id) + (joined.joined_film_id ? "&film=" + encodeURIComponent(joined.joined_film_id) : "");
          return;
        }
        const roomId = entered;
        if (!isUuid(roomId)) throw new Error("Enter a valid public room ID or a private invitation link.");
        const { data, error } = await client.from("rooms").select("id,film_id,visibility,status,max_members").eq("id", roomId).maybeSingle();
        if (error) throw error;
        if (!data || data.visibility !== "public" || data.status !== "open") throw new Error("That public room is unavailable. Private rooms require their invitation link.");
        window.location.href = "watch.html?room=" + encodeURIComponent(data.id) + (data.film_id ? "&film=" + encodeURIComponent(data.film_id) : "");
      } catch (error) {
        feedback.textContent = error.message || "Could not join that room.";
      } finally { button.disabled = false; }
    });
  }

  const directory = $("public-room-list");
  if (directory) {
    let directoryBusy = false;
    const renderPublicRooms = async () => {
      if (directoryBusy) return;
      directoryBusy = true;
      const refreshButton = $("refresh-public-rooms");
      if (refreshButton) refreshButton.disabled = true;
      directory.setAttribute("aria-busy", "true");
      directory.textContent = "Loading public rooms…";
      try {
        await getUser();
        const { data, error } = await client.from("rooms")
          .select("id,name,max_members,created_at,film_id")
          .eq("visibility", "public").eq("status", "open")
          .order("created_at", { ascending: false }).limit(30);
        if (error) throw error;
        const { data: counts, error: countError } = await client.rpc("get_public_room_counts");
        const countByRoom = new Map();
        if (!countError) (counts || []).forEach((item) => countByRoom.set(item.room_id, Number(item.active_members) || 0));
        directory.replaceChildren();
        if (!data?.length) {
          const empty = document.createElement("p");
          empty.className = "room-directory-empty";
          empty.textContent = "There are no open rooms right now. Create one and invite others.";
          directory.append(empty);
          return;
        }
        data.forEach((room) => {
          const card = document.createElement("article");
          card.className = "public-room-card";
          const details = document.createElement("div");
          details.className = "public-room-card-details";
          const title = document.createElement("h3");
          title.textContent = room.name || "Movie night";
          const activeCount = countByRoom.has(room.id) ? countByRoom.get(room.id) : null;
          const maxMembers = Number(room.max_members) || 20;
          const isFull = activeCount !== null && activeCount >= maxMembers;
          const meta = document.createElement("p");
          meta.className = "room-capacity-copy";
          meta.textContent = activeCount === null
            ? "Capacity status unavailable · up to " + maxMembers + " people"
            : activeCount + " of " + maxMembers + " people · " + (isFull ? "Room full" : (maxMembers - activeCount) + " spaces left");
          details.append(title, meta);
          if (activeCount !== null) {
            const meter = document.createElement("div");
            meter.className = "room-capacity-track";
            meter.setAttribute("role", "progressbar");
            meter.setAttribute("aria-label", "Room capacity");
            meter.setAttribute("aria-valuemin", "0");
            meter.setAttribute("aria-valuemax", String(maxMembers));
            meter.setAttribute("aria-valuenow", String(Math.min(activeCount, maxMembers)));
            const fill = document.createElement("span");
            fill.className = "room-capacity-fill" + (isFull ? " is-full" : "");
            fill.style.width = Math.min(100, Math.round((activeCount / maxMembers) * 100)) + "%";
            meter.append(fill);
            details.append(meter);
          }
          const action = document.createElement("div");
          action.className = "room-card-action";
          if (isFull) {
            const full = document.createElement("span");
            full.className = "room-full-label";
            full.textContent = "Room full";
            action.append(full);
          } else {
            const join = document.createElement("a");
            join.className = "button button-small";
            join.href = "watch.html?room=" + encodeURIComponent(room.id) + (room.film_id ? "&film=" + encodeURIComponent(room.film_id) : "");
            join.textContent = "Join room →";
            action.append(join);
          }
          card.append(details, action);
          directory.append(card);
        });
        if (countError) {
          const note = document.createElement("p");
          note.className = "room-directory-note";
          note.textContent = "Live capacity is temporarily unavailable. The room will still check space when you join.";
          directory.append(note);
        }
      } catch (error) {
        directory.textContent = error.message || "Could not load public rooms.";
      } finally {
        directoryBusy = false;
        directory.removeAttribute("aria-busy");
        if (refreshButton) refreshButton.disabled = false;
      }
    };
    renderPublicRooms();
    $("refresh-public-rooms")?.addEventListener("click", renderPublicRooms);
    window.setInterval(() => {
      if (document.visibilityState === "visible") renderPublicRooms();
    }, 25000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") renderPublicRooms();
    });
  }

  const params = new URLSearchParams(window.location.search);
  const roomId = params.get("room");
  let privateInviteCode = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("invite") || "";
  const chatForm = $("room-chat-form");
  const chatInput = $("room-chat-input");
  const chatBox = $("chat-messages");
  if (!chatForm || !chatBox || !roomId || !isUuid(roomId)) return;

  setText("watch-room-status", "Connecting…");
  setText("watch-room-access", "Public room");
  setText("watch-room-code", roomId.slice(0, 8).toUpperCase());
  setText("chat-local-note", "Connecting to live room chat…");
  const toggle = $("toggle-floating-chat");
  const panel = $("floating-chat-panel");
  if (panel) panel.hidden = false;
  if (toggle) toggle.setAttribute("aria-expanded", "true");
  toggle?.addEventListener("click", () => {
    if (!panel) return;
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
  });
  $("close-floating-chat")?.addEventListener("click", () => {
    if (panel) panel.hidden = true;
    toggle?.setAttribute("aria-expanded", "false");
  });
  $("copy-room-invite")?.addEventListener("click", async () => {
    const feedback = $("voice-chat-status");
    try {
      const inviteUrl = new URL(window.location.href);
      inviteUrl.hash = privateInviteCode ? "invite=" + encodeURIComponent(privateInviteCode) : "";
      await navigator.clipboard.writeText(inviteUrl.href);
      setText("copy-room-invite", "Room link copied");
      if (feedback) feedback.textContent = privateInviteCode
        ? "Private invitation link copied. Only share it with people you want to invite."
        : "Public room link copied. Anyone can join while space is available.";
    } catch {
      if (feedback) feedback.textContent = "Copy is unavailable. Copy the room address from your browser.";
    }
  });

  let channel = null;
  let heartbeatTimer = null;
  let currentUser = null;
  let lastSentAt = 0;
  const seen = new Set();
  const messageElements = new Map();
  let isRoomHost = false;

  const appendMessage = (message, author) => {
    let item = messageElements.get(message.id);
    if (item) {
      if (message.hidden_at) {
        item.classList.add("chat-message-hidden");
        const body = item.querySelector(".chat-message-body");
        if (body) body.textContent = "Message removed by host.";
        item.querySelector(".chat-message-actions")?.remove();
      }
      return;
    }
    seen.add(message.id);
    chatBox.querySelector(".chat-empty-message")?.remove();
    item = document.createElement("article");
    item.className = "chat-message";
    item.dataset.messageId = message.id;
    const name = document.createElement("strong");
    name.textContent = author || "Viewer";
    const body = document.createElement("p");
    body.className = "chat-message-body";
    body.textContent = message.hidden_at ? "Message removed by host." : message.message;
    const time = document.createElement("time");
    time.dateTime = message.created_at;
    time.textContent = new Date(message.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
    item.append(name, body, time);
    if (message.hidden_at) item.classList.add("chat-message-hidden");
    if (!message.hidden_at && (isRoomHost || message.sender_id !== currentUser.id)) {
      const actions = document.createElement("div");
      actions.className = "chat-message-actions";
      if (!isRoomHost) {
        const report = document.createElement("button");
        report.type = "button";
        report.className = "chat-message-action";
        report.textContent = "Report";
        report.addEventListener("click", async () => {
          const answer = window.prompt("Report reason: spam, harassment, inappropriate, or other");
          if (answer === null) return;
          const reason = answer.trim().toLowerCase();
          if (!["spam","harassment","inappropriate","other"].includes(reason)) {
            setText("chat-local-note", "Choose spam, harassment, inappropriate, or other.");
            return;
          }
          report.disabled = true;
          const { error } = await client.from("room_message_reports").insert({
            room_id:roomId,message_id:message.id,reporter_id:currentUser.id,reason
          });
          if (error) {
            report.disabled = false;
            setText("chat-local-note", error.code === "23505" ? "You have already reported this message." : "The report could not be sent. " + (error.message || ""));
            return;
          }
          report.textContent = "Reported";
          setText("chat-local-note", "Report sent privately to the room host.");
        });
        actions.append(report);
      }
      if (isRoomHost) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "chat-message-action";
        remove.textContent = "Remove";
        remove.addEventListener("click", async () => {
          if (!window.confirm("Remove this message for everyone in the room?")) return;
          remove.disabled = true;
          const { error } = await client.from("room_messages")
            .update({hidden_at:new Date().toISOString(),hidden_reason:"Removed by host"})
            .eq("id",message.id).eq("room_id",roomId);
          if (error) {
            remove.disabled = false;
            setText("chat-local-note", "Message could not be removed. " + (error.message || ""));
            return;
          }
          appendMessage({...message,hidden_at:new Date().toISOString()},author);
          setText("chat-local-note", "Message removed for everyone.");
          renderMessageReports().catch(() => {});
        });
        actions.append(remove);
      }
      item.append(actions);
    }
    messageElements.set(message.id,item);
    chatBox.append(item);
    while (chatBox.children.length > 60) {
      const first = chatBox.firstElementChild;
      if (first?.dataset?.messageId) messageElements.delete(first.dataset.messageId);
      first?.remove();
    }
    chatBox.scrollTop = chatBox.scrollHeight;
    const count = $("floating-chat-count");
    if (count) { count.hidden = false; count.textContent = String(seen.size); }
  };

  const loadMessages = async () => {
    const {data,error} = await client.from("room_messages")
      .select("id,room_id,sender_id,message,created_at,hidden_at")
      .eq("room_id",roomId).order("created_at",{ascending:true}).limit(50);
    if (error) throw error;
    const ids = [...new Set((data || []).map((item) => item.sender_id))];
    let names = {};
    if (ids.length) {
      const {data:profiles} = await client.from("profiles").select("id,display_name").in("id",ids);
      (profiles || []).forEach((profile) => { names[profile.id] = profile.display_name; });
    }
    (data || []).forEach((item) => appendMessage(item,names[item.sender_id] || (item.sender_id === currentUser.id ? "You" : "Viewer")));
  };

  const renderMessageReports = async () => {
    const list = $("room-message-reports");
    if (!list || !isRoomHost) return;
    list.textContent = "Loading reports…";
    const {data:reports,error} = await client.from("room_message_reports")
      .select("id,message_id,reporter_id,reason,details,created_at")
      .eq("room_id",roomId).order("created_at",{ascending:false}).limit(30);
    if (error) throw error;
    list.replaceChildren();
    if (!reports?.length) {
      const empty = document.createElement("p");
      empty.className = "host-room-hint";
      empty.textContent = "No reports yet.";
      list.append(empty);
      setText("room-message-report-count","0");
      return;
    }
    const messageIds = [...new Set(reports.map((r) => r.message_id))];
    const reporterIds = [...new Set(reports.map((r) => r.reporter_id))];
    const [{data:messages},{data:profiles}] = await Promise.all([
      client.from("room_messages").select("id,message,hidden_at").in("id",messageIds),
      client.from("profiles").select("id,display_name").in("id",reporterIds)
    ]);
    const messageById = new Map((messages || []).map((m) => [m.id,m]));
    const names = new Map((profiles || []).map((p) => [p.id,p.display_name]));
    reports.forEach((report) => {
      const card = document.createElement("article");
      card.className = "room-message-report";
      const heading = document.createElement("strong");
      heading.textContent = report.reason.replace(/_/g," ") + " · " + (names.get(report.reporter_id) || "Viewer");
      const excerpt = document.createElement("p");
      const message = messageById.get(report.message_id);
      excerpt.textContent = message?.hidden_at ? "Message already removed." : (message?.message || "Message no longer available.");
      const date = document.createElement("small");
      date.textContent = new Date(report.created_at).toLocaleString();
      card.append(heading,excerpt,date);
      if (report.details) {
        const details = document.createElement("p");
        details.textContent = report.details;
        card.append(details);
      }
      if (message && !message.hidden_at) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "button button-small button-outline";
        remove.textContent = "Remove message";
        remove.addEventListener("click",async () => {
          if (!window.confirm("Remove this reported message for everyone?")) return;
          remove.disabled = true;
          const {error:hideError} = await client.from("room_messages")
            .update({hidden_at:new Date().toISOString(),hidden_reason:"Removed after report"})
            .eq("id",report.message_id).eq("room_id",roomId);
          if (hideError) {
            remove.disabled = false;
            setText("room-message-report-feedback","Could not remove message: " + hideError.message);
            return;
          }
          setText("room-message-report-feedback","Message removed for everyone.");
          await renderMessageReports();
        });
        card.append(remove);
      }
      list.append(card);
    });
    setText("room-message-report-count",String(reports.length));
  };
  const connect = async () => {
    try {
      currentUser = await getUser();
      if (privateInviteCode) {
        const { data: joinedData, error: inviteError } = await client.rpc("join_private_room", { p_invite_code: privateInviteCode });
        if (inviteError) throw inviteError;
        const joined = Array.isArray(joinedData) ? joinedData[0] : joinedData;
        if (!joined?.joined_room_id || joined.joined_room_id !== roomId) throw new Error("This private invitation does not match the room link.");
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      const { data: room, error: roomError } = await client.from("rooms")
        .select("id,name,visibility,status,host_id,film_id,max_members").eq("id", roomId).maybeSingle();
      if (roomError) throw roomError;
      if (!room || !["public","private"].includes(room.visibility) || room.status !== "open") throw new Error("This room is unavailable or has closed.");
      isRoomHost = room.host_id === currentUser.id;
      setText("watch-room-access", room.visibility === "private" ? "Private room" : "Public room");
      if (room.visibility === "public") {
        document.body.classList.add("public-room-mode");
        document.querySelector(".private-room-tools")?.setAttribute("hidden", "");
        $("private-video-strip")?.setAttribute("hidden", "");
        document.querySelector(".cinema-player")?.setAttribute("hidden", "");
        const publicVideo = $("cinema-video");
        if (publicVideo) {
          publicVideo.pause();
          publicVideo.removeAttribute("src");
          publicVideo.load();
        }
        const stageMessage = $("stage-message");
        if (stageMessage) {
          stageMessage.hidden = false;
          const eyebrow = stageMessage.querySelector(".eyebrow");
          const playMark = stageMessage.querySelector(".stage-play");
          const heading = stageMessage.querySelector("h2");
          const description = stageMessage.querySelector("p:last-child");
          if (eyebrow) eyebrow.textContent = "PUBLIC ROOM";
          if (playMark) playMark.hidden = true;
          if (heading) heading.textContent = "Live room chat";
          if (description) description.textContent = "Movie playback is disabled in public rooms. Use a private room for movie viewing.";
        }
        setText("room-media-label", "Public room chat");
        if (room.host_id !== currentUser.id) {
          const { data: existingMembership, error: membershipReadError } = await client.from("room_members")
            .select("room_id").eq("room_id", roomId).eq("user_id", currentUser.id).maybeSingle();
          if (membershipReadError) throw membershipReadError;
          if (!existingMembership) {
            const { error: joinError } = await client.from("room_members")
              .insert({ room_id: roomId, user_id: currentUser.id, member_role: "viewer" });
            if (joinError) {
              if (/room is full/i.test(joinError.message)) throw new Error("This room is full. Try another public room.");
              throw joinError;
            }
          }
        }
      } else {
        const { data: privateMembership, error: privateMembershipError } = await client.from("room_members")
          .select("room_id").eq("room_id", roomId).eq("user_id", currentUser.id).maybeSingle();
        if (privateMembershipError) throw privateMembershipError;
        if (!privateMembership) throw new Error("This is a private room. Use its invitation link to join.");
        document.body.classList.add("private-room-mode");
        window.dispatchEvent(new Event("movies:private-room-ready"));
        setText("voice-chat-status", "Private room access verified. Join the private call when ready; camera and microphone are shared only after you enable them.");
      }
      channel = client
        .channel("room-chat:" + roomId)
        .on("postgres_changes", {
          event: "INSERT",
          schema: "public",
          table: "room_messages",
          filter: "room_id=eq." + roomId
        }, async (payload) => {
          const message = payload.new;
          let author = message.sender_id === currentUser.id ? "You" : "Viewer";
          if (message.sender_id !== currentUser.id) {
            const { data: profile } = await client.from("profiles")
              .select("display_name").eq("id", message.sender_id).maybeSingle();
            if (profile?.display_name) author = profile.display_name;
          }
          appendMessage(message, author);
        })
        .on("postgres_changes", {
          event: "UPDATE", schema: "public", table: "room_messages", filter: "room_id=eq." + roomId
        }, (payload) => {
          const message = payload.new;
          if (message.hidden_at) {
            const existing = messageElements.get(message.id);
            appendMessage(message, existing?.querySelector("strong")?.textContent || "Viewer");
          }
        })
        .on("postgres_changes", {
          event: "INSERT", schema: "public", table: "room_members", filter: "room_id=eq." + roomId
        }, async () => {
          try {
            await refreshPresence();
            await renderParticipants();
            setText("room-participant-feedback", "A participant joined the room.");
          } catch (error) {
            setText("room-participant-feedback", "Room activity changed. Refreshing participant details…");
          }
        })
        .on("postgres_changes", {
          event: "DELETE", schema: "public", table: "room_members", filter: "room_id=eq." + roomId
        }, async () => {
          try {
            await refreshPresence();
            await renderParticipants();
            setText("room-participant-feedback", "A participant left the room.");
          } catch (error) {
            setText("room-participant-feedback", "Room activity changed. Refreshing participant details…");
          }
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setText("chat-local-note", "Live room chat connected.");
            loadMessages().catch((error) => {
              setText("chat-local-note", error.message || "Previous messages could not be loaded.");
            });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setText("chat-local-note", "Live chat connection interrupted. Reconnecting…");
          } else if (status === "CLOSED") {
            setText("chat-local-note", "Live chat is disconnected.");
          }
        });

      const closeRoomButton = $("close-public-room");
      const closeRoomFeedback = $("room-close-feedback");
      const disableClosedRoom = (notice) => {
        setText("watch-room-status", "Closed");
        setText("chat-local-note", notice || "The host has closed this room.");
        chatInput.disabled = true;
        chatForm.querySelector('button[type="submit"]')?.setAttribute("disabled", "");
        if (closeRoomButton) closeRoomButton.disabled = true;
        if (heartbeatTimer) { window.clearInterval(heartbeatTimer); heartbeatTimer = null; }
      };
      const leaveButton = $("leave-public-room");
      if (room.host_id !== currentUser.id && leaveButton) {
        leaveButton.hidden = false;
        leaveButton.addEventListener("click", async () => {
          leaveButton.disabled = true;
          setText("room-participant-feedback", "Leaving the room…");
          const { error: leaveError } = await client.from("room_members")
            .delete().eq("room_id", roomId).eq("user_id", currentUser.id).eq("member_role", "viewer");
          if (leaveError) {
            leaveButton.disabled = false;
            setText("room-participant-feedback", "Could not leave the room: " + leaveError.message);
            return;
          }
          setText("room-participant-feedback", "You left the room.");
          window.location.href = "rooms.html?left=1";
        });
      }
      if (room.host_id === currentUser.id && closeRoomButton) {
        closeRoomButton.hidden = false;
        closeRoomButton.addEventListener("click", async () => {
          if (!window.confirm("Close this room? Everyone will lose access to its live chat, and new guests will not be able to join.")) return;
          closeRoomButton.disabled = true;
          if (closeRoomFeedback) closeRoomFeedback.textContent = "Closing room…";
          const { error: closeError } = await client.from("rooms").update({ status: "closed" }).eq("id", roomId).eq("host_id", currentUser.id);
          if (closeError) {
            if (closeRoomFeedback) closeRoomFeedback.textContent = closeError.message || "The room could not be closed.";
            closeRoomButton.disabled = false;
            return;
          }
          if (closeRoomFeedback) closeRoomFeedback.textContent = "Room closed. Its invitation link will no longer work.";
          disableClosedRoom("The host has closed this room.");
        });
      }
      const roster = $("room-participant-list");
      const hostTools = $("host-room-tools");
      const rosterSearch = $("room-participant-search");
      const refreshRoster = $("refresh-room-roster");
      if (isRoomHost) {
        hostTools?.removeAttribute("hidden");
        $("refresh-room-reports")?.addEventListener("click", async () => {
          const button = $("refresh-room-reports");
          button.disabled = true;
          try { await renderMessageReports(); setText("room-message-report-feedback","Reports refreshed."); }
          catch (error) { setText("room-message-report-feedback","Could not load reports. " + (error.message || "")); }
          finally { button.disabled = false; }
        });
        renderMessageReports().catch((error) => setText("room-message-report-feedback","Reports could not be loaded. " + (error.message || "")));
      }
      const applyRosterFilter = () => {
        const query = (rosterSearch?.value || "").trim().toLocaleLowerCase();
        roster?.querySelectorAll(".room-participant-row").forEach((row) => {
          row.hidden = query && !row.dataset.search?.includes(query);
        });
      };
      rosterSearch?.addEventListener("input", applyRosterFilter);
      refreshRoster?.addEventListener("click", async () => {
        refreshRoster.disabled = true;
        setText("room-participant-feedback", "Refreshing participant list…");
        try { await renderParticipants(); setText("room-participant-feedback", "Participant list is up to date."); }
        catch (error) { setText("room-participant-feedback", "Could not refresh participants. " + (error.message || "")); }
        finally { refreshRoster.disabled = false; }
      });
      const renderParticipants = async () => {
        if (!roster) return;
        const { data: members, error: memberError } = await client.from("room_members")
          .select("user_id,member_role,last_seen_at")
          .eq("room_id", roomId)
          .gte("last_seen_at", new Date(Date.now() - 90000).toISOString())
          .order("joined_at", { ascending: true });
        if (memberError) throw memberError;
        const ids = [...new Set((members || []).map((member) => member.user_id))];
        let names = {};
        if (ids.length) {
          const { data: profiles } = await client.from("profiles").select("id,display_name").in("id", ids);
          (profiles || []).forEach((profile) => { names[profile.id] = profile.display_name; });
        }
        let moderation = [];
        if (room.host_id === currentUser.id) {
          $("room-moderation-blocks-panel")?.removeAttribute("hidden");
          const { data: actions, error: moderationError } = await client.from("room_moderation")
            .select("id,user_id,action,expires_at").eq("room_id", roomId).gt("expires_at", new Date().toISOString());
          if (moderationError) throw moderationError;
          moderation = actions || [];
        }
        roster.replaceChildren();
        (members || []).forEach((member) => {
          const row = document.createElement("div");
          row.className = "room-participant-row";
          const displayName = names[member.user_id] || (member.user_id === currentUser.id ? "You" : "Viewer");
          row.dataset.search = (displayName + " " + member.member_role).toLocaleLowerCase();
          const label = document.createElement("span");
          label.textContent = displayName + (member.member_role === "host" ? " · Host" : "");
          row.append(label);
          if (room.host_id === currentUser.id && member.member_role === "viewer" && member.user_id !== currentUser.id) {
            const activeMute = moderation.find((item) => item.user_id === member.user_id && item.action === "mute");
            if (activeMute) {
              const muted = document.createElement("small");
              muted.textContent = "Muted until " + new Date(activeMute.expires_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
              row.append(muted);
            }
            const mute = document.createElement("button");
            mute.type = "button";
            mute.className = "button button-small button-outline";
            mute.textContent = activeMute ? "Unmute" : "Mute 5m";
            mute.addEventListener("click", async () => {
              mute.disabled = true;
              let result;
              if (activeMute) {
                result = await client.from("room_moderation").delete()
                  .eq("room_id", roomId).eq("user_id", member.user_id).eq("action", "mute");
              } else {
                const cleanup = await client.from("room_moderation").delete()
                  .eq("room_id", roomId).eq("user_id", member.user_id).eq("action", "mute")
                  .lte("expires_at", new Date().toISOString());
                if (cleanup.error) result = cleanup;
                else result = await client.from("room_moderation").insert({
                  room_id:roomId,user_id:member.user_id,action:"mute",
                  expires_at:new Date(Date.now()+5*60*1000).toISOString(),created_by:currentUser.id
                });
              }
              if (result.error) {
                mute.disabled = false;
                setText("room-participant-feedback", "Moderation action failed: " + result.error.message);
                return;
              }
              setText("room-participant-feedback", activeMute ? "Chat mute lifted." : "Viewer muted for 5 minutes.");
              await renderParticipants();
            });
            row.append(mute);
            const block = document.createElement("button");
            block.type = "button";
            block.className = "button button-small button-outline";
            block.textContent = "Block 24h";
            block.addEventListener("click", async () => {
              if (!window.confirm("Block this guest from this room for 24 hours? They will be removed and cannot rejoin during that time.")) return;
              block.disabled = true;
              const cleanup = await client.from("room_moderation").delete()
                .eq("room_id", roomId).eq("user_id", member.user_id).eq("action", "block")
                .lte("expires_at", new Date().toISOString());
              if (cleanup.error) {
                block.disabled = false;
                setText("room-participant-feedback", "Could not prepare the block: " + cleanup.error.message);
                return;
              }
              const { error: blockError } = await client.from("room_moderation").insert({
                room_id:roomId,user_id:member.user_id,action:"block",
                expires_at:new Date(Date.now()+24*60*60*1000).toISOString(),created_by:currentUser.id
              });
              if (blockError) {
                block.disabled = false;
                setText("room-participant-feedback", "Could not block this guest: " + blockError.message);
                return;
              }
              await client.from("room_members").delete().eq("room_id", roomId).eq("user_id", member.user_id).eq("member_role", "viewer");
              setText("room-participant-feedback", "Guest blocked from this room for 24 hours.");
              await renderParticipants();
            });
            row.append(block);
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "button button-small button-outline";
            remove.textContent = "Remove";
            remove.setAttribute("aria-label", "Remove " + (names[member.user_id] || "viewer") + " from this room");
            remove.addEventListener("click", async () => {
              if (!window.confirm("Remove this viewer from the room? They can rejoin while the room is open and has space.")) return;
              remove.disabled = true;
              const { error } = await client.from("room_members").delete()
                .eq("room_id", roomId).eq("user_id", member.user_id).eq("member_role", "viewer");
              if (error) {
                remove.disabled = false;
                setText("room-participant-feedback", "Could not remove that viewer. " + error.message);
                return;
              }
              setText("room-participant-feedback", "Viewer removed from this room.");
              await renderParticipants();
            });
            row.append(remove);
          }
          roster.append(row);
        });
        if (!members?.length) {
          const empty = document.createElement("p");
          empty.textContent = "No active participants yet.";
          roster.append(empty);
        }
        setText("room-participant-count", String(members?.length || 0) + " active");
        applyRosterFilter();
        const blockedList = $("room-blocked-list");
        if (blockedList && room.host_id === currentUser.id) {
          blockedList.replaceChildren();
          const blocked = moderation.filter((item) => item.action === "block");
          blocked.forEach((item) => {
            const row = document.createElement("div");
            row.className = "room-participant-row";
            const label = document.createElement("span");
            label.textContent = (names[item.user_id] || "Guest") + " · blocked until " + new Date(item.expires_at).toLocaleString();
            const unblock = document.createElement("button");
            unblock.type = "button";
            unblock.className = "button button-small button-outline";
            unblock.textContent = "Unblock";
            unblock.addEventListener("click", async () => {
              unblock.disabled = true;
              const { error } = await client.from("room_moderation").delete().eq("id", item.id);
              if (error) {
                unblock.disabled = false;
                setText("room-participant-feedback", "Could not lift block: " + error.message);
                return;
              }
              setText("room-participant-feedback", "Room block lifted.");
              await renderParticipants();
            });
            row.append(label, unblock);
            blockedList.append(row);
          });
          if (!blocked.length) {
            const emptyBlocked = document.createElement("p");
            emptyBlocked.textContent = "No active room blocks.";
            blockedList.append(emptyBlocked);
          }
        }
      };
      const refreshPresence = async () => {
        const presenceFunction = room.visibility === "private" ? "touch_private_room_membership" : "touch_public_room_membership";
        const { data: activeCount, error: presenceError } = await client.rpc(presenceFunction, { target_room_id: roomId });
        if (presenceError) throw presenceError;
        setText("watch-room-capacity", activeCount + " / " + room.max_members + " here");
      };
      await refreshPresence();
      await renderParticipants();
      heartbeatTimer = window.setInterval(() => {
        refreshPresence().then(renderParticipants).catch(async () => {
          const { data: latestRoom } = await client.from("rooms").select("status").eq("id", roomId).maybeSingle();
          if (!latestRoom || latestRoom.status !== "open") disableClosedRoom("The host has closed this room.");
          else setText("watch-room-capacity", "Reconnecting…");
        });
      }, 30000);
    } catch (error) {
      setText("watch-room-status", "Unavailable");
      setText("chat-local-note", error.message || "Could not connect to this room.");
      chatInput.disabled = true;
      chatForm.querySelector('button[type="submit"]')?.setAttribute("disabled", "");
    }
  };

  chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentUser) return;
    const message = chatInput.value.trim();
    if (!message) return;
    if (message.length > 300) { setText("chat-local-note", "Messages must be 300 characters or fewer."); return; }
    if (Date.now() - lastSentAt < 1200) { setText("chat-local-note", "Please wait a moment before sending another message."); return; }
    const button = chatForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { error } = await client.from("room_messages").insert({room_id:roomId,sender_id:currentUser.id,message});
      if (error) {
        const reason = error.message || "";
        if (/muted, blocked|not an active member|row-level security|can_send_room_message/i.test(reason)) {
          throw new Error("Chat is unavailable for your account in this room.");
        }
        if (/wait a moment/i.test(reason)) {
          throw new Error("Please wait a moment before sending another message.");
        }
        if (/300 characters|cannot be empty/i.test(reason)) {
          throw new Error("Messages must contain 1–300 characters.");
        }
        throw error;
      }
      lastSentAt = Date.now();
      chatInput.value = "";
      setText("chat-local-note", "Message sent.");
    } catch (error) {
      setText("chat-local-note", error.message || "Message could not be sent.");
    } finally { button.disabled = false; }
  });

  connect();
  window.addEventListener("beforeunload", () => {
    if (heartbeatTimer) window.clearInterval(heartbeatTimer);
    if (channel) client.removeChannel(channel);
  });
})();
