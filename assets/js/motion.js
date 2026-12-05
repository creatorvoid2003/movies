(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Shared world map: every screen is a destination in the same cinema world.
  const pageName = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
  const worldLocation = ({
    "index.html": "home", "library.html": "explore", "film.html": "explore",
    "rooms.html": "plaza", "watch.html": "cinema", "admin.html": "studio",
    "account.html": "home", "auth.html": "home"
  })[pageName] || "home";
  const worldClass = ({
    home: "world-home", explore: "world-library", plaza: "world-rooms",
    cinema: "world-watch", studio: "world-studio"
  })[worldLocation] || "world-home";
  document.body.classList.add("world-page", worldClass);

  // Add one shared, lightweight atmosphere layer to every destination.
  const atmosphere = document.createElement("div");
  atmosphere.className = "living-atmosphere";
  atmosphere.setAttribute("aria-hidden", "true");
  ["living-sun", "living-moon", "living-cloud cloud-a", "living-cloud cloud-b",
   "living-cloud cloud-c", "living-bird bird-a", "living-bird bird-b",
   "living-bird bird-c", "living-grass"].forEach(classNames => {
    const layer = document.createElement("span");
    layer.className = classNames;
    atmosphere.appendChild(layer);
  });
  document.body.prepend(atmosphere);

  // Use device-local time only; no location permission or network request.
  const setDayPhase = () => {
    const hour = new Date().getHours();
    const phase = hour < 6 ? "night" : hour < 9 ? "dawn" :
      hour < 16 ? "day" : hour < 19 ? "golden-hour" : hour < 21 ? "dusk" : "night";
    document.body.dataset.dayphase = phase;
    const sunProgress = Math.max(0, Math.min(1, (hour - 6) / 13));
    atmosphere.style.setProperty("--sun-height", (13 + Math.sin(sunProgress * Math.PI) * 27) + "%");
    atmosphere.style.setProperty("--sun-side", (8 + sunProgress * 72) + "%");
  };
  setDayPhase();

  // Give each destination its own distant natural horizon while keeping one
  // continuous atmosphere layer shared across the site.
  const horizon = document.createElement("span");
  horizon.className = "living-horizon";
  horizon.setAttribute("aria-hidden", "true");
  const terrain = document.createElement("span");
  terrain.className = "living-terrain";
  terrain.setAttribute("aria-hidden", "true");
  atmosphere.append(horizon, terrain);

  // A light night-sky layer and low-level fireflies make the same world feel
  // alive after sunset. Fixed positions avoid random layout shifts on mobile.
  const nightSky = document.createElement("div");
  nightSky.className = "living-night-sky";
  nightSky.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 36; i += 1) {
    const star = document.createElement("span");
    star.className = "living-star";
    star.style.setProperty("--star-x", ((i * 37 + 11) % 97) + "%");
    star.style.setProperty("--star-y", ((i * 19 + 7) % 57) + "%");
    star.style.setProperty("--star-delay", ((i % 9) * -0.7) + "s");
    nightSky.appendChild(star);
  }
  atmosphere.appendChild(nightSky);

  const fireflies = document.createElement("div");
  fireflies.className = "living-fireflies";
  fireflies.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 8; i += 1) {
    const light = document.createElement("span");
    light.className = "living-firefly";
    light.style.setProperty("--fly-x", ((i * 29 + 8) % 94) + "%");
    light.style.setProperty("--fly-y", (68 + (i % 4) * 7) + "%");
    light.style.setProperty("--fly-delay", ((i % 6) * -1.1) + "s");
    fireflies.appendChild(light);
  }
  atmosphere.appendChild(fireflies);


  const siteHeader = document.querySelector(".site-header");
  if (siteHeader && !document.querySelector(".world-trail")) {
    const destinations = [
      { id: "home", label: "Home", icon: "⌂", href: "index.html" },
      { id: "explore", label: "Explore", icon: "✧", href: "library.html" },
      { id: "plaza", label: "Plaza", icon: "◉", href: "rooms.html" },
      { id: "cinema", label: "Cinema", icon: "▶", href: "watch.html" },
      { id: "studio", label: "Studio", icon: "⌘", href: "admin.html" }
    ];
    const trail = document.createElement("nav");
    trail.className = "world-trail";
    trail.setAttribute("aria-label", "Explore world locations");
    destinations.forEach(place => {
      const link = document.createElement("a");
      link.href = place.href;
      link.innerHTML = '<span class="world-pin" aria-hidden="true"></span><span></span>';
      link.querySelector(".world-pin").textContent = place.icon;
      link.querySelector("span:last-child").textContent = place.label;
      if (place.id === worldLocation) link.setAttribute("aria-current", "page");
      trail.appendChild(link);
    });
    siteHeader.insertAdjacentElement("afterend", trail);
  }

  const sceneButton = document.getElementById("scene-interact");
  const scene = document.querySelector(".earth-world");
  const sceneResponse = document.getElementById("scene-response");
  if (sceneButton && scene && sceneResponse) {
    sceneButton.addEventListener("click", () => {
      const awake = scene.classList.toggle("scene-awake");
      document.body.classList.toggle("world-awake", awake);
      sceneButton.setAttribute("aria-pressed", String(awake));
      sceneButton.querySelector(".scene-interact-label").textContent = awake ? "Close the scene" : "Touch to interact";
      sceneResponse.textContent = awake ? "The landscape comes alive. Choose where your story goes next." : "The world is waiting for you to explore.";
    });
  }
  // Let the homepage landscape respond gently to pointer and touch movement.
  // This is a small layered parallax effect, not a camera or a full 3D scene.
  const landscape = document.querySelector(".earth-world");
  if (landscape && !reduceMotion) {
    const depthLayers = [
      [".earth-sun", 0.18],
      [".earth-cloud-one", 0.32],
      [".earth-cloud-two", 0.24],
      [".earth-mountain-back", 0.48],
      [".earth-mountain-front", 0.72],
      [".earth-forest", 0.9]
    ].map(([selector, depth]) => [landscape.querySelector(selector), depth])
      .filter(([element]) => element);
    let parallaxFrame = 0;
    const moveLandscape = event => {
      const bounds = landscape.getBoundingClientRect();
      const x = Math.max(-0.5, Math.min(0.5, (event.clientX - bounds.left) / bounds.width - 0.5));
      const y = Math.max(-0.5, Math.min(0.5, (event.clientY - bounds.top) / bounds.height - 0.5));
      if (parallaxFrame) return;
      parallaxFrame = window.requestAnimationFrame(() => {
        depthLayers.forEach(([element, depth]) => {
          element.style.setProperty("--parallax-x", (x * depth * -22).toFixed(1) + "px");
          element.style.setProperty("--parallax-y", (y * depth * -12).toFixed(1) + "px");
        });
        parallaxFrame = 0;
      });
    };
    const resetLandscape = () => {
      depthLayers.forEach(([element]) => {
        element.style.setProperty("--parallax-x", "0px");
        element.style.setProperty("--parallax-y", "0px");
      });
    };
    landscape.addEventListener("pointermove", moveLandscape, { passive: true });
    landscape.addEventListener("pointerleave", resetLandscape, { passive: true });
    landscape.addEventListener("pointerup", resetLandscape, { passive: true });
    landscape.addEventListener("pointercancel", resetLandscape, { passive: true });
  }

  if (reduceMotion) return;

  document.documentElement.classList.add("motion-ready");

  const revealTargets = [
    "main > section", ".section-heading", ".trust-strip > div",
    ".step-card", ".community-banner", ".room-option-card",
    ".studio-panel", ".studio-metric", ".profile-shortcut",
    ".public-film-card", ".film-card", ".studio-catalog-item",
    ".public-room-card", ".film-detail-layout", ".film-more",
    ".auth-card", ".account-panel", ".site-footer"
  ].join(",");

  let sequence = 0;
  const reveal = (root) => {
    const nodes = [];
    if (root.matches?.(revealTargets)) nodes.push(root);
    root.querySelectorAll?.(revealTargets).forEach(node => nodes.push(node));
    nodes.forEach(node => {
      if (node.dataset.motionSeen) return;
      node.dataset.motionSeen = "1";
      node.dataset.reveal = "pending";
      node.style.setProperty("--reveal-delay", Math.min((sequence++ % 5) * 75, 300) + "ms");
      observer.observe(node);
    });
  };

  // Show one pending node. GSAP drives the animation when it has loaded;
  // otherwise the CSS transition on [data-reveal="visible"] does the work.
  const showNode = (node) => {
    if (node.dataset.reveal !== "pending") return;
    const delay = parseFloat(node.style.getPropertyValue("--reveal-delay")) / 1000 || 0;
    if (!window.gsap) {
      node.dataset.reveal = "visible";
      return;
    }
    node.style.transition = "none"; // stop the CSS transition fighting GSAP
    window.gsap.fromTo(node,
      { opacity: 0, y: 28, filter: "blur(3px)" },
      {
        opacity: 1, y: 0, filter: "blur(0px)", duration: 0.8, delay, ease: "power3.out",
        onComplete: () => {
          node.dataset.reveal = "visible";
          window.gsap.set(node, { clearProps: "opacity,transform,filter" });
          node.style.removeProperty("transition");
        }
      });
  };

  // Without IntersectionObserver there is nothing to wait for: show everything.
  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          showNode(entry.target);
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -35px 0px" })
    : { observe: showNode, unobserve() {} };

  // Failsafe: if the observer has not revealed what is on screen shortly after
  // load, show it anyway so the page can never stay blank.
  const revealVisibleFallback = () => {
    document.querySelectorAll('[data-reveal="pending"]').forEach(node => {
      const rect = node.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        showNode(node);
        observer.unobserve?.(node);
      }
    });
  };
  window.addEventListener("load", () => window.setTimeout(revealVisibleFallback, 1500));

  reveal(document);
  const mutations = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === 1) reveal(node);
    }));
  });
  mutations.observe(document.body, { childList: true, subtree: true });

  const progress = document.createElement("div");
  progress.className = "scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.appendChild(progress);

  let ticking = false;
  const updateProgress = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const amount = max > 0 ? window.scrollY / max : 0;
    progress.style.transform = "scaleX(" + Math.min(1, Math.max(0, amount)) + ")";
    ticking = false;
  };
  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateProgress);
    }
  }, { passive: true });
  updateProgress();

  document.querySelectorAll(".main-nav a").forEach(link => {
    link.addEventListener("click", () => {
      const destination = link.getAttribute("href") || "";
      if (destination.startsWith("#")) {
        const target = document.querySelector(destination);
        target?.classList.add("section-arrive");
        window.setTimeout(() => target?.classList.remove("section-arrive"), 850);
      }
    });
  });

  // Subtle 3D card tilt on desktop; touch devices keep their natural scroll behavior.
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const tiltTargets = ".step-card, .room-option-card, .studio-panel, .studio-metric, .profile-shortcut, .public-room-card, .auth-card, .account-panel, .panel";
    document.querySelectorAll(tiltTargets).forEach(card => {
      card.addEventListener("pointermove", event => {
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - .5;
        const y = (event.clientY - rect.top) / rect.height - .5;
        card.style.setProperty("--tilt-x", (x * 4).toFixed(2) + "deg");
        card.style.setProperty("--tilt-y", (-y * 3).toFixed(2) + "deg");
        card.classList.add("motion-tilt");
      });
      card.addEventListener("pointerleave", () => {
        card.style.setProperty("--tilt-x", "0deg");
        card.style.setProperty("--tilt-y", "0deg");
        card.classList.remove("motion-tilt");
      });
    });
  }

  // Gentle poster depth follows the pointer on devices that support hover.
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll(".public-film-card, .film-card").forEach(card => {
      card.addEventListener("pointermove", event => {
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        card.style.setProperty("--art-x", (x * 7).toFixed(2) + "px");
        card.style.setProperty("--art-y", (y * 7).toFixed(2) + "px");
      });
      card.addEventListener("pointerleave", () => {
        card.style.setProperty("--art-x", "0px");
        card.style.setProperty("--art-y", "0px");
      });
    });
  }

  // Slow the hero glow slightly behind the page scroll for a layered feel.
  const heroGlow = document.querySelector(".hero-visual .visual-glow");
  if (heroGlow) {
    let glowTicking = false;
    window.addEventListener("scroll", () => {
      if (glowTicking) return;
      glowTicking = true;
      window.requestAnimationFrame(() => {
        heroGlow.style.setProperty("--glow-offset",
          Math.min(window.scrollY * 0.11, 52).toFixed(1) + "px");
        glowTicking = false;
      });
    }, { passive: true });
  }


  // A calm, pointer-led sense of depth in the virtual lobby.
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const lobby = document.querySelector(".hero-home");
    const screen = document.querySelector(".cinema-screen");
    if (lobby && screen) {
      let frame = 0;
      lobby.addEventListener("pointermove", event => {
        if (frame) return;
        frame = window.requestAnimationFrame(() => {
          const rect = lobby.getBoundingClientRect();
          const px = (event.clientX - rect.left) / rect.width - .5;
          const py = (event.clientY - rect.top) / rect.height - .5;
          screen.style.transform = "rotateY(" + (-10 + px * 7).toFixed(2) + "deg) rotateX(" + (5 - py * 5).toFixed(2) + "deg) translateZ(32px)";
          frame = 0;
        });
      });
      lobby.addEventListener("pointerleave", () => { screen.style.transform = ""; });
    }
  }

})();