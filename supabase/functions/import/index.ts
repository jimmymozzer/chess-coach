import { createClient } from "npm:@supabase/supabase-js@2";
import { type Db, type GameRow, importAll, type RatingRow } from "./parse.ts";

const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

// Upserts only write the columns in GameRow, so notes and review are never overwritten.
const db: Db = {
  async lastPlayedAt(site) {
    const { data, error } = await sb.from("coach_games").select("played_at").eq("site", site)
      .order("played_at", { ascending: false }).limit(1);
    check(error);
    return data?.[0]?.played_at ?? null;
  },
  async upsertGames(rows: GameRow[]) {
    if (!rows.length) return;
    check((await sb.from("coach_games").upsert(rows, { onConflict: "id" })).error);
  },
  async upsertRatings(rows: RatingRow[]) {
    if (!rows.length) return;
    check((await sb.from("coach_ratings").upsert(rows, { onConflict: "day,site,speed" })).error);
  },
  async logImport(site, ok, detail) {
    check((await sb.from("coach_import_log").insert({ site, ok, detail })).error);
  },
};

Deno.serve(async () => {
  const results = await importAll(fetch, db, new Date());
  return new Response(JSON.stringify(results), { headers: { "Content-Type": "application/json" } });
});
