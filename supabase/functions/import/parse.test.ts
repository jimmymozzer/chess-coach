import { assertEquals } from "jsr:@std/assert@1";
import {
  importAll,
  parseChesscomGames,
  parseChesscomRatings,
  parseLichessGames,
  parseLichessRatings,
  type Db,
  type GameRow,
  type RatingRow,
} from "./parse.ts";

const fx = (n: string) => Deno.readTextFileSync(new URL(`./fixtures/${n}`, import.meta.url));

Deno.test("parseLichessGames maps games from my side", () => {
  const rows = parseLichessGames(fx("lichess.ndjson"), "sleepytubes1");
  assertEquals(rows.length, 3);
  assertEquals(rows.map((r) => r.id), ["lichess:AbCd1234", "lichess:EfGh5678", "lichess:IjKl9012"]);
  assertEquals(rows.map((r) => r.result), ["win", "loss", "draw"]);
  assertEquals(rows.map((r) => r.colour), ["white", "black", "white"]);
  assertEquals(rows.map((r) => r.speed), ["classical", "rapid", "blitz"]);
  assertEquals(rows[0].opponent, "RivalOne");
  assertEquals(rows[0].opp_rating, 1490);
  assertEquals(rows[0].my_rating, 1528);
  assertEquals(rows[1].my_rating, 1555);
  assertEquals(rows[0].played_at, new Date(1766003600000).toISOString());
  assertEquals(rows[0].url, "https://lichess.org/AbCd1234");
  assertEquals(rows[2].rated, false);
  assertEquals(rows[0].site, "lichess");
});

Deno.test("parseLichessGames skips blank lines", () => {
  assertEquals(parseLichessGames("\n\n", "sleepytubes1"), []);
});

Deno.test("parseChesscomGames maps results, classes, case-insensitive names", () => {
  const rows = parseChesscomGames(JSON.parse(fx("chesscom.json")), "sleepytubes");
  assertEquals(rows.length, 3);
  assertEquals(rows.map((r) => r.id), [
    "chesscom:11111111-aaaa-bbbb-cccc-000000000001",
    "chesscom:11111111-aaaa-bbbb-cccc-000000000002",
    "chesscom:11111111-aaaa-bbbb-cccc-000000000003",
  ]);
  assertEquals(rows.map((r) => r.result), ["win", "loss", "draw"]);
  assertEquals(rows.map((r) => r.speed), ["rapid", "blitz", "rapid"]);
  assertEquals(rows.map((r) => r.colour), ["white", "black", "white"]);
  assertEquals(rows[0].played_at, new Date(1766300000 * 1000).toISOString());
  assertEquals(rows[1].opponent, "foe2");
  assertEquals(rows[1].opp_rating, 1350);
  assertEquals(rows[1].my_rating, 1310);
  assertEquals(rows[0].url, "https://www.chess.com/game/live/100001");
});

Deno.test("parseChesscomGames handles every result code", () => {
  const mk = (r: string) => ({
    games: [{ url: "u", pgn: "", time_class: "rapid", rated: true, end_time: 1, uuid: r,
      white: { username: "me", rating: 1, result: r }, black: { username: "x", rating: 1, result: "win" } }],
  });
  const loss = ["checkmated", "resigned", "timeout", "abandoned", "lose"];
  const draw = ["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"];
  for (const r of loss) assertEquals(parseChesscomGames(mk(r), "me")[0].result, "loss", r);
  for (const r of draw) assertEquals(parseChesscomGames(mk(r), "me")[0].result, "draw", r);
  assertEquals(parseChesscomGames(mk("win"), "me")[0].result, "win");
});

Deno.test("parse ratings", () => {
  assertEquals(parseLichessRatings(JSON.parse(fx("lichess-user.json")), "2026-12-18"), [
    { day: "2026-12-18", site: "lichess", speed: "classical", rating: 1528 },
    { day: "2026-12-18", site: "lichess", speed: "rapid", rating: 1555 },
    { day: "2026-12-18", site: "lichess", speed: "puzzle", rating: 1900 },
  ]);
  assertEquals(parseChesscomRatings(JSON.parse(fx("chesscom-stats.json")), "2026-12-18"), [
    { day: "2026-12-18", site: "chesscom", speed: "rapid", rating: 1305 },
  ]);
  assertEquals(parseLichessRatings({}, "2026-12-18"), []);
  assertEquals(parseChesscomRatings({}, "2026-12-18"), []);
});

function fakeDb() {
  const games = new Map<string, GameRow & { notes?: string; review?: string }>();
  const ratings = new Map<string, RatingRow>();
  const log: { site: string; ok: boolean; detail: string }[] = [];
  const db: Db = {
    lastPlayedAt: (site) => {
      const ts = [...games.values()].filter((g) => g.site === site).map((g) => g.played_at).sort();
      return Promise.resolve(ts.length ? ts[ts.length - 1] : null);
    },
    upsertGames: (rows) => {
      for (const r of rows) games.set(r.id, { ...games.get(r.id), ...r });
      return Promise.resolve();
    },
    upsertRatings: (rows) => {
      for (const r of rows) ratings.set(`${r.day}|${r.site}|${r.speed}`, r);
      return Promise.resolve();
    },
    logImport: (site, ok, detail) => {
      log.push({ site, ok, detail });
      return Promise.resolve();
    },
  };
  return { db, games, ratings, log };
}

function fetcher(opts: { lichessStatus?: number; chesscomStatus?: number; urls?: string[]; headers?: Headers[] } = {}) {
  return ((input: Request | URL | string, init?: RequestInit) => {
    const url = String(input);
    opts.urls?.push(url);
    opts.headers?.push(new Headers(init?.headers));
    const json = (body: string, status = 200) => Promise.resolve(new Response(body, { status }));
    if (url.startsWith("https://lichess.org/api/games/user/")) {
      return json(opts.lichessStatus && opts.lichessStatus !== 200 ? "" : fx("lichess.ndjson"), opts.lichessStatus ?? 200);
    }
    if (url.startsWith("https://lichess.org/api/user/")) {
      return json(fx("lichess-user.json"), opts.lichessStatus ?? 200);
    }
    if (url.startsWith("https://api.chess.com/pub/player/sleepytubes/games/")) {
      return json(fx("chesscom.json"), opts.chesscomStatus ?? 200);
    }
    if (url === "https://api.chess.com/pub/player/sleepytubes/stats") {
      return json(fx("chesscom-stats.json"), opts.chesscomStatus ?? 200);
    }
    return json("not found", 404);
  }) as typeof fetch;
}

const NOW = new Date("2026-12-18T06:17:00Z");

Deno.test("importAll imports both sites", async () => {
  const { db, games, ratings, log } = fakeDb();
  const res = await importAll(fetcher(), db, NOW);
  assertEquals(res.map((r) => [r.site, r.ok]), [["lichess", true], ["chesscom", true]]);
  assertEquals(games.size, 6);
  assertEquals(ratings.size, 4);
  assertEquals(log.length, 2);
  assertEquals(log.every((l) => l.ok), true);
});

Deno.test("importAll: Lichess 429 logs error, Chess.com still imports, nothing deleted", async () => {
  const { db, games, log } = fakeDb();
  await db.upsertGames(parseLichessGames(fx("lichess.ndjson"), "sleepytubes1"));
  const before = games.size;
  const res = await importAll(fetcher({ lichessStatus: 429 }), db, NOW);
  assertEquals(res[0].site, "lichess");
  assertEquals(res[0].ok, false);
  assertEquals(res[1].site, "chesscom");
  assertEquals(res[1].ok, true);
  assertEquals(games.size, before + 3);
  assertEquals(log.find((l) => l.site === "lichess")?.ok, false);
});

Deno.test("importAll: Chess.com 403 logs error, Lichess still imports", async () => {
  const { db, games } = fakeDb();
  const res = await importAll(fetcher({ chesscomStatus: 403 }), db, NOW);
  assertEquals(res.map((r) => r.ok), [true, false]);
  assertEquals(games.size, 3);
});

Deno.test("importAll twice leaves one row per game and preserves notes/review", async () => {
  const { db, games, ratings } = fakeDb();
  await importAll(fetcher(), db, NOW);
  games.get("lichess:AbCd1234")!.notes = "my note";
  games.get("lichess:AbCd1234")!.review = "my review";
  await importAll(fetcher(), db, NOW);
  assertEquals(games.size, 6);
  assertEquals(ratings.size, 4);
  assertEquals(games.get("lichess:AbCd1234")!.notes, "my note");
  assertEquals(games.get("lichess:AbCd1234")!.review, "my review");
});

Deno.test("importAll upserted rows never carry notes or review", async () => {
  const seen: GameRow[] = [];
  const { db } = fakeDb();
  const spy: Db = { ...db, upsertGames: (r) => { seen.push(...r); return db.upsertGames(r); } };
  await importAll(fetcher(), spy, NOW);
  for (const r of seen) {
    assertEquals("notes" in r, false);
    assertEquals("review" in r, false);
  }
});

Deno.test("importAll request details: since, headers, months", async () => {
  const { db } = fakeDb();
  const urls: string[] = [];
  const headers: Headers[] = [];
  await importAll(fetcher({ urls, headers }), db, NOW);
  const sixtyDays = NOW.getTime() - 60 * 86400000;
  const lg = urls.find((u) => u.includes("/api/games/user/"))!;
  assertEquals(lg.includes(`since=${sixtyDays}`), true);
  assertEquals(lg.includes("perfType=rapid,classical,blitz"), true);
  assertEquals(lg.includes("pgnInJson=true"), true);
  assertEquals(lg.includes("opening=true"), true);
  assertEquals(urls.includes("https://api.chess.com/pub/player/sleepytubes/games/2026/12"), true);
  assertEquals(urls.includes("https://api.chess.com/pub/player/sleepytubes/games/2026/11"), true);
  const cc = headers[urls.findIndex((u) => u.includes("api.chess.com"))];
  assertEquals(cc.get("User-Agent"), "chess-coach (personal training app)");
  assertEquals(headers[urls.indexOf(lg)].get("Accept"), "application/x-ndjson");

  // second run uses last played_at as since
  const urls2: string[] = [];
  await importAll(fetcher({ urls: urls2 }), db, NOW);
  const lg2 = urls2.find((u) => u.includes("/api/games/user/"))!;
  assertEquals(lg2.includes(`since=${1766200600000 - 48 * 3600000}`), true);
});

Deno.test("importAll January wraps to last year's December", async () => {
  const { db } = fakeDb();
  const urls: string[] = [];
  await importAll(fetcher({ urls }), db, new Date("2027-01-05T06:17:00Z"));
  assertEquals(urls.includes("https://api.chess.com/pub/player/sleepytubes/games/2027/01"), true);
  assertEquals(urls.includes("https://api.chess.com/pub/player/sleepytubes/games/2026/12"), true);
});

Deno.test("importAll survives a thrown fetch", async () => {
  const { db, games } = fakeDb();
  const f = ((u: string) => String(u).includes("lichess.org") ? Promise.reject(new Error("net")) : fetcher()(u)) as typeof fetch;
  const res = await importAll(f, db, NOW);
  assertEquals(res.map((r) => r.ok), [false, true]);
  assertEquals(games.size, 3);
});

const lichessLine = (id: string, status: string, winner?: string) =>
  JSON.stringify({ id, rated: true, speed: "rapid", createdAt: 1766000000000, lastMoveAt: 1766000100000, status,
    ...(winner ? { winner } : {}),
    players: { white: { user: { name: "sleepytubes1" }, rating: 1500 }, black: { user: { name: "Foe" }, rating: 1500 } } });

Deno.test("parseLichessGames skips unfinished games", () => {
  for (const s of ["created", "started", "aborted", "noStart", "unknownFinish"]) {
    assertEquals(parseLichessGames(lichessLine("x1", s), "sleepytubes1"), [], s);
  }
});

Deno.test("parseLichessGames: stalemate is a draw, winner keeps win/loss", () => {
  assertEquals(parseLichessGames(lichessLine("x2", "stalemate"), "sleepytubes1")[0].result, "draw");
  assertEquals(parseLichessGames(lichessLine("x3", "outoftime", "white"), "sleepytubes1")[0].result, "win");
  assertEquals(parseLichessGames(lichessLine("x4", "mate", "black"), "sleepytubes1")[0].result, "loss");
});

Deno.test("importAll: logImport rejecting is logged and results still returned", async () => {
  const { db } = fakeDb();
  db.logImport = () => Promise.reject(new Error("log down"));
  const errs: unknown[][] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => { errs.push(a); };
  try {
    const res = await importAll(fetcher({ lichessStatus: 429 }), db, NOW);
    assertEquals(res.map((r) => [r.site, r.ok]), [["lichess", false], ["chesscom", true]]);
    assertEquals(errs.some((a) => String(a[0]).includes("import lichess failed")), true);
    assertEquals(errs.filter((a) => String(a[0]).includes("logImport failed")).length, 2);
  } finally {
    console.error = orig;
  }
});
