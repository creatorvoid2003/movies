/* Local camera and microphone preview. This does not transmit media to other participants. */
(() => {
  const params = new URLSearchParams(window.location.search);
  const hasRoom = params.has("room");

  const cameraButton = document.getElementById("toggle-camera");
  const microphoneButton = document.getElementById("toggle-microphone");
  const preview = document.getElementById("local-preview");
  const avatar = document.getElementById("local-avatar");
  const stateLabel = document.getElementById("local-media-state");
  const status = document.getElementById("voice-chat-status");
  if (!cameraButton || !microphoneButton || !preview || !stateLabel) return;
  const startLocalPreview = () => {
    if (hasRoom && !document.body.classList.contains("private-room-mode")) return;
    initializeLocalPreview();
  };

  const initializeLocalPreview = () => {
  if (window.MOVIES_LOCAL_MEDIA_INITIALIZED) return;
  window.MOVIES_LOCAL_MEDIA_INITIALIZED = true;
  let stream = new MediaStream();
  window.MOVIES_LOCAL_MEDIA_STREAM = stream;
  let cameraBusy = false;
  let microphoneBusy = false;

  const tracks = (kind) => stream.getTracks().filter((track) => track.kind === kind);
  const update = () => {
    const cameraOn = tracks("video").some((track) => track.readyState === "live" && track.enabled);
    const microphoneOn = tracks("audio").some((track) => track.readyState === "live" && track.enabled);
    cameraButton.textContent = cameraOn ? "Turn camera off" : "Turn camera on";
    microphoneButton.textContent = microphoneOn ? "Turn mic off" : "Turn mic on";
    cameraButton.setAttribute("aria-pressed", String(cameraOn));
    microphoneButton.setAttribute("aria-pressed", String(microphoneOn));
    stateLabel.textContent = (cameraOn ? "CAMERA ON" : "CAMERA OFF") + " · " + (microphoneOn ? "MIC ON" : "MIC OFF");
    preview.hidden = !cameraOn;
    if (avatar) avatar.hidden = cameraOn;
    if (preview.srcObject !== stream) preview.srcObject = stream;
    if (cameraOn) preview.play().catch(() => {});
  };

  const showStatus = (message) => {
    if (status) status.textContent = message;
  };

  const explainError = (error, device) => {
    if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") {
      return "Permission for the " + device + " was denied. Allow it in your browser settings and try again.";
    }
    if (error?.name === "NotFoundError" || error?.name === "DevicesNotFoundError") {
      return "No " + device + " was found on this device.";
    }
    if (error?.name === "NotReadableError" || error?.name === "TrackStartError") {
      return "The " + device + " is busy in another app. Close that app and try again.";
    }
    return "Could not start the " + device + ". " + (error?.message || "Check browser permissions and try again.");
  };

  cameraButton.addEventListener("click", async () => {
    if (cameraBusy) return;
    cameraBusy = true;
    cameraButton.disabled = true;
    try {
      const existing = tracks("video");
      if (existing.length) {
        existing.forEach((track) => { track.stop(); stream.removeTrack(track); });
        update();
        window.dispatchEvent(new CustomEvent("movies:local-media-changed", { detail: { stream } }));
        showStatus("Camera is off. Local preview only; nothing is being sent to other people.");
      } else {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access is not supported by this browser.");
        const cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
        cameraStream.getVideoTracks().forEach((track) => {
          stream.addTrack(track);
          track.addEventListener("ended", update, { once: true });
        });
        update();
        window.dispatchEvent(new CustomEvent("movies:local-media-changed", { detail: { stream } }));
        showStatus("Camera preview is active on this device only. It is not being shared with room members.");
      }
    } catch (error) {
      showStatus(explainError(error, "camera"));
    } finally {
      cameraBusy = false;
      cameraButton.disabled = false;
    }
  });

  microphoneButton.addEventListener("click", async () => {
    if (microphoneBusy) return;
    microphoneBusy = true;
    microphoneButton.disabled = true;
    try {
      const existing = tracks("audio");
      if (existing.length) {
        existing.forEach((track) => { track.stop(); stream.removeTrack(track); });
        update();
        window.dispatchEvent(new CustomEvent("movies:local-media-changed", { detail: { stream } }));
        showStatus("Microphone is off. Local preview only; no audio is being sent to other people.");
      } else {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access is not supported by this browser.");
        const microphoneStream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        microphoneStream.getAudioTracks().forEach((track) => {
          stream.addTrack(track);
          track.addEventListener("ended", update, { once: true });
        });
        update();
        window.dispatchEvent(new CustomEvent("movies:local-media-changed", { detail: { stream } }));
        showStatus("Microphone is active on this device only. It is not being shared with room members.");
      }
    } catch (error) {
      showStatus(explainError(error, "microphone"));
    } finally {
      microphoneBusy = false;
      microphoneButton.disabled = false;
    }
  });

  document.getElementById("toggle-mini-screens")?.addEventListener("click", (event) => {
    const strip = document.getElementById("private-video-strip");
    const button = event.currentTarget;
    if (!strip) return;
    strip.hidden = !strip.hidden;
    button.textContent = strip.hidden ? "Show mini screens" : "Hide mini screens";
    button.setAttribute("aria-expanded", String(!strip.hidden));
  });

  window.addEventListener("pagehide", () => {
    stream.getTracks().forEach((track) => track.stop());
    window.dispatchEvent(new CustomEvent("movies:local-media-changed", { detail: { stream: new MediaStream() } }));
  });

  update();
  showStatus("Camera and microphone are off. Turn them on to test your device. This preview is local only; media sharing is not connected yet.");
  };
  if (hasRoom) {
    if (document.body.classList.contains("private-room-mode")) startLocalPreview();
    else window.addEventListener("movies:private-room-ready", startLocalPreview, { once: true });
  } else {
    startLocalPreview();
  }
})();
