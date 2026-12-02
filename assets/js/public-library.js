/* Public Supabase-backed film catalogue. Only published rows are requested. */
(() => {
  const grid = document.getElementById("public-film-grid");
  if (!grid) return;
  const search = document.getElementById("movie-search");
  const status = document.getElementById("catalog-status");
  const empty = document.getElementById("catalog-empty");
  const filters = [...document.querySelectorAll("[data-filter]")];
  let films = [];
  let activeFilter = "all";
  const render = () => {
    const query = (search?.value || "").trim().toLowerCase();
    const matches = films.filter((film) => {
      const category = String(film.category || "").toLowerCase();
      return (!query || [film.title, category, film.description].some((v) => String(v || "").toLowerCase().includes(query))) &&
        (activeFilter === "all" || category === activeFilter);
    });
    grid.replaceChildren();
    matches.forEach((film) => {
      const card = document.createElement("article");
      card.className = "public-film-card";
      const artwork = document.createElement("div");
      artwork.className = "public-film-artwork";
      if (film.poster_signed_url) {
        const image = document.createElement("img");
        image.src = film.poster_signed_url;
        image.alt = film.title + " poster";
        image.loading = "lazy";
        artwork.append(image);
      } else {
        artwork.setAttribute("aria-hidden", "true");
        const symbol = document.createElement("span");
        symbol.textContent = (film.title || "M").trim().charAt(0).toUpperCase();
        artwork.append(symbol);
      }
      const copy = document.createElement("div");
      copy.className = "public-film-copy";
      const category = document.createElement("p");
      category.className = "eyebrow";
      category.textContent = film.category || "FEATURE FILM";
      const title = document.createElement("h3");
      title.textContent = film.title;
      const description = document.createElement("p");
      description.textContent = film.description || "A film ready for your next movie night.";
      const actions = document.createElement("div");
      actions.className = "public-film-actions";
      const details = document.createElement("a");
      details.className = "text-link";
      details.href = "film.html?film=" + encodeURIComponent(film.id);
      details.textContent = "View details";
      const link = document.createElement("a");
      link.className = "button button-small";
      link.href = "watch.html?film=" + encodeURIComponent(film.id);
      link.textContent = "Watch film";
      actions.append(details, link);
      copy.append(category, title, description, actions);
      card.append(artwork, copy);
      grid.append(card);
    });
    if (empty) {
      empty.hidden = matches.length > 0;
      const heading = empty.querySelector("h3");
      const note = empty.querySelector("p:not(.eyebrow)");
      const action = empty.querySelector("a");
      const noPublishedFilms = films.length === 0;
      if (heading) heading.textContent = noPublishedFilms
        ? "The screen is waiting for its first story."
        : "No films match your search.";
      if (note) note.textContent = noPublishedFilms
        ? "Films published by an administrator in Movies Studio appear here."
        : "Try another title or choose a different category to see more films.";
      if (action) action.hidden = !noPublishedFilms;
    }
    if (status) status.textContent = !films.length ? "No films have been published yet."
      : !matches.length ? "No films match this search or category."
      : matches.length + " published " + (matches.length === 1 ? "film" : "films") + " available.";
  };
  filters.forEach((button) => button.addEventListener("click", () => {
    activeFilter = button.dataset.filter || "all";
    filters.forEach((item) => {
      const selected = item === button;
      item.classList.toggle("active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    render();
  }));
  search?.addEventListener("input", render);
  const load = async () => {
    try {
      const config = window.MOVIES_SUPABASE_CONFIG;
      if (!config?.url || !config?.publishableKey || !window.supabase) throw new Error("The public catalogue service is not configured.");
      const client = window.supabase.createClient(config.url, config.publishableKey);
      const { data, error } = await client.from("films").select("id,title,description,category,poster_storage_path")
        .eq("published", true).order("created_at", { ascending: false });
      if (error) throw error;
      films = await Promise.all((data || []).map(async (film) => {
        if (!film.poster_storage_path) return { ...film, poster_signed_url: null };
        try {
          const response = await fetch(config.url.replace(/\/$/, "") + "/functions/v1/get-film-poster", {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: config.publishableKey },
            body: JSON.stringify({ filmId: film.id })
          });
          const result = await response.json();
          return { ...film, poster_signed_url: response.ok ? result.signedUrl || null : null };
        } catch (_) {
          return { ...film, poster_signed_url: null };
        }
      }));
      const categoryRow = document.querySelector(".filter-row");
      if (categoryRow) {
        const categories = [...new Set(films.map((film) => String(film.category || "").trim()).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b));
        categoryRow.replaceChildren();
        const options = [{ label: "All films", value: "all" },
          ...categories.map((category) => ({ label: category, value: category.toLowerCase() }))];
        options.forEach((option, index) => {
          const button = document.createElement("button");
          button.className = "filter-chip" + (index === 0 ? " active" : "");
          button.type = "button";
          button.textContent = option.label;
          button.dataset.filter = option.value;
          button.setAttribute("aria-pressed", String(index === 0));
          button.addEventListener("click", () => {
            activeFilter = option.value;
            [...categoryRow.querySelectorAll("[data-filter]")].forEach((item) => {
              const selected = item === button;
              item.classList.toggle("active", selected);
              item.setAttribute("aria-pressed", String(selected));
            });
            render();
          });
          categoryRow.append(button);
        });
      }
      render();
    } catch (error) {
      if (status) status.textContent = "The public catalogue could not load. Please refresh in a moment.";
      console.error("Public catalogue load failed:", error.message);
    }
  };
  load();
})();
