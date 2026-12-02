import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = "https://creatorvoid2003.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" }
});

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const origin = request.headers.get("origin");
  if (origin && origin !== allowedOrigin) return json({ error: "Origin not allowed." }, 403);
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) return json({ error: "Poster service is not configured." }, 503);
    const body = await request.json();
    const filmId = typeof body?.filmId === "string" ? body.filmId : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(filmId)) {
      return json({ error: "A valid film ID is required." }, 400);
    }
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: film, error: filmError } = await admin.from("films")
      .select("id,owner_id,poster_storage_path")
      .eq("id", filmId).eq("published", true).maybeSingle();
    if (filmError) {
      console.error("Published poster lookup failed:", filmError.message);
      return json({ error: "Could not verify this film right now." }, 500);
    }
    if (!film || !film.poster_storage_path) return json({ error: "No public poster is available." }, 404);
    const path = film.poster_storage_path;
    const pathParts = path.split("/");
    const validDraftId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pathParts[1] || "");
    if (
      pathParts.length !== 3 ||
      pathParts[0] !== film.owner_id ||
      !validDraftId ||
      !pathParts[2] ||
      pathParts[2] === "." ||
      pathParts[2] === ".." ||
      pathParts[2].includes("\\")
    ) {
      return json({ error: "The poster storage reference is invalid." }, 404);
    }
    const { data: signed, error: signedError } = await admin.storage.from("film-posters").createSignedUrl(path, 21600);
    if (signedError || !signed?.signedUrl) {
      console.error("Signed poster URL failed:", signedError?.message);
      return json({ error: "A temporary poster link could not be created." }, 503);
    }
    return json({ filmId: film.id, signedUrl: signed.signedUrl, expiresIn: 21600 });
  } catch (error) {
    console.error("Poster request failed:", error instanceof Error ? error.message : "Unknown error");
    return json({ error: "The poster request could not be completed." }, 500);
  }
});