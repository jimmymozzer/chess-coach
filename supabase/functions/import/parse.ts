// Pure parsing and import logic. No Node-only APIs and no supabase import,
// so it runs in Deno and is testable without network.

export type GameRow = {
  id: string;
  site: "lichess" | "chesscom";
  played_at: string;
  speed: string | null;
  rated: boolean | null;
  colour: "white" | "black" | null;
  result: "win" | "loss" | "draw" | null;
  opponent: string | null;
  opp_rating: number | null;
  my_rating: number | null;
  pgn: string | null;
  url: string | null;
};

export type RatingRow = { day: string; site: "lichess" | "chesscom"; speed: string; rating: number };

export interface Db {
  lastPlayedAt(site: string): Promise<string | null>;
  upsertGames(rows: GameRow[]): Promise<void>;
  upsertRatings(rows: RatingRow[]): Promise<void>;
  logImport(site: string, ok: boolean, detail: string): Promise<void>;
}

export const LICHESS_USER = "sleepytubes1";
export const CHESSCOM_USER = "sleepytubes";
const CHESSCOM_UA = "chess-coach (personal training app)";
const DAY_MS = 86400000;

const same = (a: unknown, b: string) => typeof a === "string" && a.toLowerCase() === b.toLowerCase();
// deno-lint-ignore no-explicit-any
type Json = any;
const num = (v: unknown): number | null => (typeof v === "number" && isFinite(v) ? v : null);

// Statuses of games that are not finished: never imported.
const LICHESS_UNFINISHED = new Set(["created", "started", "aborted", "noStart", "unknownFinish"]);
// Statuses that mean a draw when there is no winner.
const LICHESS_DRAW = new Set(["draw", "stalemate", "outoftime", "timeout", "insufficientMaterialClaim"]);
const SINCE_OVERLAP_MS = 48 * 3600000;

export function parseLichessGames(ndjson: string, me: string): GameRow[] {
  const rows: GameRow[] = [];
  for (const line of ndjson.split("\n")) {
    if (!line.trim()) continue;
    const g: Json = JSON.parse(line);
    const w = g.players?.white, b = g.players?.black;
    const iAmWhite = same(w?.user?.name, me);
    const iAmBlack = same(b?.user?.name, me);
    if (!iAmWhite && !iAmBlack) continue;
    const mine = iAmWhite ? w : b, theirs = iAmWhite ? b : w;
    const colour = iAmWhite ? "white" : "black";
    if (LICHESS_UNFINISHED.has(g.status)) continue;
    let result: "win" | "loss" | "draw";
    if (g.winner === "white" || g.winner === "black") result = g.winner === colour ? "win" : "loss";
    else if (LICHESS_DRAW.has(g.status)) result = "draw";
    else continue; // no winner and not a known draw status: do not guess
    const at = num(g.lastMoveAt) ?? num(g.createdAt);
    if (at === null || typeof g.id !== "string") continue;
    rows.push({
      id: `lichess:${g.id}`,
      site: "lichess",
      played_at: new Date(at).toISOString(),
      speed: g.speed ?? null,
      rated: typeof g.rated === "boolean" ? g.rated : null,
      colour,
      result,
      opponent: theirs?.user?.name ?? null,
      opp_rating: num(theirs?.rating),
      my_rating: num(mine?.rating),
      pgn: g.pgn ?? null,
      url: `https://lichess.org/${g.id}`,
    });
  }
  return rows;
}

const LOSS = new Set(["checkmated", "resigned", "timeout", "abandoned", "lose"]);
const DRAW = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);

function chesscomResult(code: unknown): "win" | "loss" | "draw" | null {
  if (code === "win") return "win";
  if (typeof code !== "string") return null;
  if (LOSS.has(code)) return "loss";
  if (DRAW.has(code)) return "draw";
  return null;
}

export function parseChesscomGames(json: unknown, me: string): GameRow[] {
  const rows: GameRow[] = [];
  const games: Json[] = (json as Json)?.games ?? [];
  for (const g of games) {
    const iAmWhite = same(g.white?.username, me);
    const iAmBlack = same(g.black?.username, me);
    if (!iAmWhite && !iAmBlack) continue;
    const mine = iAmWhite ? g.white : g.black, theirs = iAmWhite ? g.black : g.white;
    const end = num(g.end_time);
    if (end === null || typeof g.uuid !== "string") continue;
    rows.push({
      id: `chesscom:${g.uuid}`,
      site: "chesscom",
      played_at: new Date(end * 1000).toISOString(),
      speed: g.time_class ?? null,
      rated: typeof g.rated === "boolean" ? g.rated : null,
      colour: iAmWhite ? "white" : "black",
      result: chesscomResult(mine?.result),
      opponent: theirs?.username ?? null,
      opp_rating: num(theirs?.rating),
      my_rating: num(mine?.rating),
      pgn: g.pgn ?? null,
      url: g.url ?? null,
    });
  }
  return rows;
}

export function parseLichessRatings(userJson: unknown, day: string): RatingRow[] {
  const perfs: Json = (userJson as Json)?.perfs ?? {};
  const out: RatingRow[] = [];
  for (const speed of ["classical", "rapid", "puzzle"]) {
    const r = num(perfs[speed]?.rating);
    if (r !== null) out.push({ day, site: "lichess", speed, rating: r });
  }
  return out;
}

export function parseChesscomRatings(statsJson: unknown, day: string): RatingRow[] {
  const r = num((statsJson as Json)?.chess_rapid?.last?.rating);
  return r === null ? [] : [{ day, site: "chesscom", speed: "rapid", rating: r }];
}

async function get(fetcher: typeof fetch, url: string, headers: Record<string, string>, okOn404 = false) {
  const res = await fetcher(url, { headers });
  if (okOn404 && res.status === 404) return null;
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res;
}

async function importLichess(fetcher: typeof fetch, db: Db, now: Date, day: string): Promise<string> {
  const last = await db.lastPlayedAt("lichess");
  const since = last ? new Date(last).getTime() - SINCE_OVERLAP_MS : now.getTime() - 60 * DAY_MS;
  const gamesUrl = `https://lichess.org/api/games/user/${LICHESS_USER}?since=${since}` +
    `&perfType=rapid,classical,blitz&pgnInJson=true&opening=true`;
  const gamesRes = await get(fetcher, gamesUrl, { Accept: "application/x-ndjson" });
  const games = parseLichessGames(await gamesRes!.text(), LICHESS_USER);
  const userRes = await get(fetcher, `https://lichess.org/api/user/${LICHESS_USER}`, { Accept: "application/json" });
  const ratings = parseLichessRatings(await userRes!.json(), day);
  await db.upsertGames(games);
  await db.upsertRatings(ratings);
  return `${games.length} games, ${ratings.length} ratings`;
}

function monthUrl(year: number, month: number) {
  return `https://api.chess.com/pub/player/${CHESSCOM_USER}/games/${year}/${String(month).padStart(2, "0")}`;
}

async function importChesscom(fetcher: typeof fetch, db: Db, now: Date, day: string): Promise<string> {
  const headers = { "User-Agent": CHESSCOM_UA, Accept: "application/json" };
  const y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  const games: GameRow[] = [];
  for (const [yy, mm] of [[prev.y, prev.m], [y, m]]) {
    const res = await get(fetcher, monthUrl(yy, mm), headers, true); // 404 = no games that month
    if (res) games.push(...parseChesscomGames(await res.json(), CHESSCOM_USER));
  }
  const statsRes = await get(fetcher, `https://api.chess.com/pub/player/${CHESSCOM_USER}/stats`, headers);
  const ratings = parseChesscomRatings(await statsRes!.json(), day);
  await db.upsertGames(games);
  await db.upsertRatings(ratings);
  return `${games.length} games, ${ratings.length} ratings`;
}

export async function importAll(
  fetcher: typeof fetch,
  db: Db,
  now: Date,
): Promise<{ site: string; ok: boolean; detail: string }[]> {
  const day = now.toISOString().slice(0, 10);
  const jobs: [string, () => Promise<string>][] = [
    ["lichess", () => importLichess(fetcher, db, now, day)],
    ["chesscom", () => importChesscom(fetcher, db, now, day)],
  ];
  const results: { site: string; ok: boolean; detail: string }[] = [];
  for (const [site, run] of jobs) {
    let ok = true, detail: string;
    try {
      detail = await run();
    } catch (e) {
      ok = false;
      detail = e instanceof Error ? e.message : String(e);
    }
    if (!ok) console.error(`import ${site} failed: ${detail}`);
    try {
      await db.logImport(site, ok, detail);
    } catch (logErr) {
      console.error(`logImport failed for ${site} (ok=${ok}, detail=${detail}):`, logErr);
    }
    results.push({ site, ok, detail });
  }
  return results;
}
