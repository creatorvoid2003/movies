/* Small private-room WebRTC call. Media starts only after an explicit click. */
(() => {
  const params = new URLSearchParams(location.search);
  const roomId = params.get("room");
  const config = window.MOVIES_SUPABASE_CONFIG;
  if (!roomId || !config || !window.supabase) return;

  const client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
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
    const record = { pc, ...tile, pendingIce: earlyIce.get(id) || [], initiate };
    earlyIce.delete(id);
    peers.set(id, record);

    pc.onnegotiationneeded = async () => {
      if (!record.initiate || !joined || pc.signalingState !== "stable") return;
      try {
        const offer = await pc.createOffer();
        if (pc.signalingState !== "stable") return;
        await pc.setLocalDescription(offer);
        await send({ to: id, kind: "offer", description: pc.localDescription });
      } catch (error) {
        setStatus("Could not update the private call connection: " + (error.message || "try again."));
      }
    };
    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        record.video.srcObject = stream;
        record.label.textContent = stream.getVideoTracks().length ? "LIVE" : "AUDIO CONNECTED";
        record.video.play().catch(() => {});
      }
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) send({ to: id, kind: "ice", candidate: event.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (["failed", "closed", "disconnected"].includes(pc.connectionState)) {
        if (pc.connectionState !== "disconnected") closePeer(id);
      }
    };
    localStream?.getTracks().forEach((track) => pc.addTrack(track, localStream));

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
    } else if (payload.kind === "renegotiate" && peer?.initiate) {
      if (peer.pc.signalingState === "stable") {
        const offer = await peer.pc.createOffer();
        await peer.pc.setLocalDescription(offer);
        await send({ to: payload.from, kind: "offer", description: peer.pc.localDescription });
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
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser does not support camera and microphone access.");
      localStream = window.MOVIES_LOCAL_MEDIA_STREAM || await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      if (!localStream.getTracks().length) throw new Error("Turn on your camera or microphone first, then join the call.");
      channel = client.channel("movies-private:" + roomId, {
        config: { private: true, broadcast: { self: false, ack: true } }
      }).on("broadcast", { event: "signal" }, ({ payload }) => {
        handleSignal(payload).catch((error) => setStatus(error.message || "Call signalling error."));
      });
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Private call channel timed out. Check private Realtime access.")), 12000);
        channel.subscribe((state) => {
          if (state === "SUBSCRIBED") { clearTimeout(timer); resolve(); }
          if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") { clearTimeout(timer); reject(new Error("Could not connect to the secure private call channel.")); }
        });
      });
      joined = true;
      button.textContent = "Leave private call";
      setStatus("Private call connected. Waiting for other members. Maximum 4 devices; network restrictions may prevent some connections.");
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
    peers.forEach(({ pc, initiate }, id) => {
      const nextTracks = new Map(next.getTracks().map((track) => [track.kind, track]));
      const senders = pc.getSenders();
      const transceivers = pc.getTransceivers();
      const kinds = new Set([
        ...senders.map((sender) => sender.track?.kind).filter(Boolean),
        ...transceivers.map((transceiver) => transceiver.receiver.track?.kind).filter(Boolean),
        ...nextTracks.keys()
      ]);
      kinds.forEach((kind) => {
        const sender = senders.find((item) =>
          item.track?.kind === kind ||
          (!item.track && transceivers.find((transceiver) => transceiver.sender === item)?.receiver.track?.kind === kind)
        );
        const track = nextTracks.get(kind) || null;
        if (sender) {
          sender.replaceTrack(track).catch(() => setStatus("Could not update your " + kind + " connection."));
        } else if (track) {
          pc.addTrack(track, next);
          if (!initiate) send({ to: id, kind: "renegotiate" });
        }
      });
    });
  });
  window.addEventListener("pagehide", () => {
    peers.forEach((_, id) => closePeer(id));
    if (channel) client.removeChannel(channel);
  });
})();
