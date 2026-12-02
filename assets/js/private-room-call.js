/* Small private-room WebRTC call. Media starts only after an explicit click. */
(() => {
  const params = new URLSearchParams(location.search);
  const roomId = params.get("room");
  const config = window.MOVIES_SUPABASE_CONFIG;
  if (!roomId || !config || !window.supabase) return;

  const client = window.moviesSupabase || window.supabase.createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
  window.moviesSupabase = client;
  const strip = document.getElementById("private-video-strip");
  const status = document.getElementById("voice-chat-status");
  const tools = document.querySelector(".private-room-tools .room-control-actions");
  if (!strip || !tools) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "button button-small";
  button.textContent = "Join private call";
  button.id = "join-private-call";
  tools.prepend(button);

  const peerId = crypto.randomUUID();
  const peers = new Map();
  const earlyIce = new Map();
  let channel = null;
  let localStream = null;
  let joined = false;
  let user = null;
  const maxCallParticipants = 4;
  const setStatus = (message) => { if (status) status.textContent = message; };

  const send = (payload) => {
    if (!channel) return Promise.resolve();
    return channel.send({ type: "broadcast", event: "signal", payload: { ...payload, from: peerId } });
  };

  const makeTile = (id) => {
    const tile = document.createElement("article");
    tile.className = "mini-screen mini-screen-remote";
    tile.dataset.peerId = id;
    const art = document.createElement("div");
    art.className = "mini-screen-art";
    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.controls = true;
    video.setAttribute("aria-label", "Remote room member camera and audio");
    video.className = "remote-preview";
    const label = document.createElement("span");
    label.className = "camera-state";
    label.textContent = "CONNECTING";
    art.append(video, label);
    const name = document.createElement("div");
    name.className = "mini-screen-name";
    const strong = document.createElement("strong");
    strong.textContent = "Room member";
    const small = document.createElement("span");
    small.textContent = "Private call";
    name.append(strong, small);
    tile.append(art, name);
    strip.append(tile);
    return { tile, video, label };
  };

  const closePeer = (id) => {
    const peer = peers.get(id);
    if (!peer) return;
    if (peer.disconnectTimer) clearTimeout(peer.disconnectTimer);
    peer.pc.close();
    peer.tile?.remove();
    peers.delete(id);
  };

  const connectPeer = async (id, initiate) => {
    if (!joined || id === peerId || peers.has(id)) return;
    if (peers.size >= maxCallParticipants - 1) {
      setStatus("This small call is full (maximum 4 devices).");
      return;
    }
    const tile = makeTile(id);
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });
    const transceivers = new Map([
      ["audio", pc.addTransceiver("audio", { direction: "sendrecv" })],
      ["video", pc.addTransceiver("video", { direction: "sendrecv" })]
    ]);
    const record = {
      pc, ...tile, transceivers, remoteStream: new MediaStream(),
      pendingIce: earlyIce.get(id) || [], initiate, disconnectTimer: null
    };
    earlyIce.delete(id);
    peers.set(id, record);

    pc.ontrack = (event) => {
      const stream = event.streams?.[0];
      if (stream) {
        record.video.srcObject = stream;
        record.label.textContent = stream.getVideoTracks().some((track) => track.readyState === "live")
          ? "LIVE" : "AUDIO CONNECTED";
      } else {
        if (!record.remoteStream.getTracks().some((track) => track.id === event.track.id)) {
          record.remoteStream.addTrack(event.track);
        }
        record.video.srcObject = record.remoteStream;
        record.label.textContent = record.remoteStream.getVideoTracks().some((track) => track.readyState === "live")
          ? "LIVE" : "AUDIO CONNECTED";
      }
      record.video.play().catch(() => {});
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) send({ to: id, kind: "ice", candidate: event.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        if (record.disconnectTimer) clearTimeout(record.disconnectTimer);
        record.disconnectTimer = null;
      } else if (pc.connectionState === "disconnected") {
        if (!record.disconnectTimer) {
          record.disconnectTimer = setTimeout(() => {
            closePeer(id);
            setStatus("A room member's call connection was lost. They can rejoin the call.");
          }, 12000);
        }
      } else if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        closePeer(id);
        setStatus("A room member's call connection failed. They can rejoin the call.");
      }
    };
    for (const track of localStream?.getTracks() || []) {
      const transceiver = transceivers.get(track.kind);
      if (transceiver) await transceiver.sender.replaceTrack(track);
    }

    if (initiate) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await send({ to: id, kind: "offer", description: pc.localDescription });
    }
  };

  const handleSignal = async (payload) => {
    if (!joined || !payload || payload.from === peerId || (payload.to && payload.to !== peerId)) return;
    if (payload.kind === "hello") {
      await connectPeer(payload.from, peerId.localeCompare(payload.from) < 0);
      await send({ to: payload.from, kind: "hello-ack" });
      return;
    }
    if (payload.kind === "hello-ack") {
      await connectPeer(payload.from, peerId.localeCompare(payload.from) < 0);
      return;
    }
    let peer = peers.get(payload.from);
    if (payload.kind === "offer") {
      if (!peer) {
        await connectPeer(payload.from, false);
        peer = peers.get(payload.from);
      }
      if (!peer) return;
      await peer.pc.setRemoteDescription(payload.description);
      for (const candidate of peer.pendingIce.splice(0)) {
        try { await peer.pc.addIceCandidate(candidate); } catch (error) { setStatus("A network candidate could not be added."); }
      }
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      await send({ to: payload.from, kind: "answer", description: peer.pc.localDescription });
    } else if (payload.kind === "answer" && peer) {
      await peer.pc.setRemoteDescription(payload.description);
      for (const candidate of peer.pendingIce.splice(0)) {
        try { await peer.pc.addIceCandidate(candidate); } catch (error) { setStatus("A network candidate could not be added."); }
      }
    } else if (payload.kind === "ice" && payload.candidate) {
      if (!peer) {
        const waiting = earlyIce.get(payload.from) || [];
        waiting.push(payload.candidate);
        earlyIce.set(payload.from, waiting);
      } else if (!peer.pc.remoteDescription) {
        peer.pendingIce.push(payload.candidate);
      } else {
        try { await peer.pc.addIceCandidate(payload.candidate); } catch (error) { setStatus("A network candidate could not be added."); }
      }
    } else if (payload.kind === "bye") {
      closePeer(payload.from);
    }
  };

  const stop = async () => {
    if (!joined) return;
    await send({ kind: "bye" });
    peers.forEach((_, id) => closePeer(id));
    if (channel) await client.removeChannel(channel);
    channel = null;
    joined = false;
    localStream = null;
    button.textContent = "Join private call";
    button.disabled = false;
    setStatus("You left the private call. Your room membership remains active.");
  };

  const start = async () => {
    if (joined) return stop();
    button.disabled = true;
    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      user = sessionData.session?.user;
      if (!user) throw new Error("Sign in or join as a guest before starting a call.");
      const { data: membership, error: memberError } = await client.from("room_members")
        .select("room_id").eq("room_id", roomId).eq("user_id", user.id).maybeSingle();
      if (memberError || !membership) throw new Error("Private room membership could not be verified.");
      const { data: room, error: roomError } = await client.from("rooms")
        .select("visibility,status").eq("id", roomId).maybeSingle();
      if (roomError || !room || room.visibility !== "private" || room.status !== "open") {
        throw new Error("This call is available only inside an open private room.");
      }
      localStream = window.MOVIES_LOCAL_MEDIA_STREAM || new MediaStream();
      channel = client.channel("movies-private:" + roomId, {
        config: { private: true, broadcast: { self: false, ack: true } }
      }).on("broadcast", { event: "signal" }, ({ payload }) => {
        handleSignal(payload).catch((error) => setStatus(error.message || "Call signalling error."));
      });
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Private call channel timed out. Check private Realtime access.")), 12000);
        channel.subscribe((state) => {
          if (state === "SUBSCRIBED") {
            clearTimeout(timer);
            resolve();
            if (joined) {
              setStatus("Private call signalling reconnected. Checking for room members…");
              send({ kind: "hello" });
            }
          } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
            clearTimeout(timer);
            if (joined) {
              setStatus("Private call signalling was interrupted. Existing connections may continue; waiting for the secure channel to reconnect.");
            } else {
              reject(new Error("Could not connect to the secure private call channel."));
            }
          }
        });
      });
      joined = true;
      button.textContent = "Leave private call";
      setStatus("You joined the private call. Camera and microphone stay off until you enable them. Maximum 4 devices; some networks may block direct connections.");
      await send({ kind: "hello" });
    } catch (error) {
      if (channel) await client.removeChannel(channel);
      channel = null;
      joined = false;
      setStatus(error.message || "Could not join the private call.");
    } finally {
      button.disabled = false;
    }
  };

  button.addEventListener("click", () => start().catch((error) => setStatus(error.message)));
  window.addEventListener("movies:local-media-changed", (event) => {
    const next = event.detail?.stream;
    if (!next || !joined) return;
    localStream = next;
    peers.forEach(({ transceivers }) => {
      ["audio", "video"].forEach((kind) => {
        const sender = transceivers.get(kind)?.sender;
        if (!sender) return;
        const track = next.getTracks().find((item) => item.kind === kind) || null;
        sender.replaceTrack(track).catch(() => setStatus("Could not update your " + kind + " connection."));
      });
    });
  });
  window.addEventListener("pagehide", () => {
    peers.forEach((_, id) => closePeer(id));
    if (channel) client.removeChannel(channel);
  });
})();
