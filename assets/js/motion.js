(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.dataset.reveal = "visible";
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -35px 0px" });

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
})();