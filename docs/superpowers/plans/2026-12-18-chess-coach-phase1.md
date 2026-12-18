# Chess coach, phase 1: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** By Sunday 20 December 2026, Jimmy has a live phone app showing this week's chess task menu and hours, a database that imports his Lichess and Chess.com games daily, and scheduled Claude check-ins that write his replies into it.

**Architecture:** Same pattern as `jimmymozzer/flat-rota`: a React + TypeScript + Tailwind app bundled by Parcel into one `index.html` served by GitHub Pages; Supabase (new project, London) with RLS on, no policies, and `security definer` functions that check an access code stored as a bcrypt hash. A Supabase edge function run daily by pg_cron imports games and ratings. Claude scheduled tasks (holding the Supabase connector) run the check-ins and write with SQL on the service side.

**Tech stack:** React 19, TypeScript, Tailwind 3.4, `@supabase/supabase-js` 2, Parcel 2 + `html-inline`, Vitest (pure logic), Playwright (smoke test against a mocked Supabase), Supabase Postgres 17, Deno edge function, pg_cron + pg_net.

**Spec:** [Chess training programme: design](https://claude.ai/artifact/ReN4U4n1ezrFrW3tkNACMW) (copy committed as `docs/superpowers/specs/2026-12-16-chess-coach-design.md`).

**Phase 2 (separate plan, by 3 January 2027):** Progress, Games and Journal tabs, Stockfish game reviews, graduation display. Phase 1 stores everything those need.

## Global constraints

- British English in all UI copy. Never mention Jimmy's job anywhere.
- No streaks, no red or "overdue" states, no wording that frames a light week as failure.
- Weeks start Monday, computed in `Europe/London`. "Today" for the check-in skip rule is the London date.
- Floor 4 hours a week = "on track"; time beyond shows as bonus. Burnout guard: over 18 hours a week for two consecutive weeks, or two weeks of feel answers mostly "hard" or missing.
- Five areas, exactly: `play` (Play and review), `tactics`, `endgames`, `strategy`, `openings`.
- Feel values, exactly: `easy`, `right`, `hard` (shown as "Easy", "About right", "Hard").
- Lichess user `sleepytubes1` (primary); Chess.com user `sleepytubes` (secondary, never drives targets).
- Repository holds code only: the publishable key may be committed; no access code, service key or personal data.
- Every check-in message starts with "Automated check-in:".

## Review focus

1. Check-in fires late on a day he logged in the app before midnight UTC but after midnight London (BST is not in play in December, but the skip rule must still use the London date): skip must use London date. Test in Task 4 (`londonDate`).
2. A reply that names no minutes, or nonsense ("did some stuff"): stored raw, `parsed` null, no log row invented. Covered in the runbook (Task 7) and its dry-run check.
3. Lichess returns 429 or Chess.com returns 403 (no User-Agent): import logs the error, keeps existing rows, retries next day. Test in Task 3 (`importAll` with failing fetch).
4. The same game imported twice: one row (upsert on `id`). Test in Task 3.
5. Wrong or changed access code on the phone: code cleared, prompt shown again with "That code didn't match." Smoke test in Task 6.

---

### Task 1: Check-in dry run (before any app work)

Proves the core loop: a scheduled task posts in a check-in thread, Jimmy replies, the session can use Supabase and can run Stockfish.

- [ ] **Step 1:** Ask the coordinator for a thread named "Chess check-ins" and get its session id.
- [ ] **Step 2:** Create a one-off scheduled task (`run_once_at` 10 minutes ahead, `persistent_session_id` = that session, `connectors: ["Supabase"]`) whose prompt is: post "Automated check-in: test run. Reply with anything, e.g. 'did 30 min of puzzles, felt easy'." then, on reply, run `mcp__Supabase__list_projects` and `pip install chess && apt-get install -y stockfish || pip download stockfish` (whichever works) and report results in this build thread.
- [ ] **Step 3:** Verify: message appeared in the check-in thread; reply woke the session; Supabase call succeeded; Stockfish runs (`stockfish` answers `uci` with `uciok`). If posting or Supabase fails, stop and re-plan delivery before Task 2.

### Task 2: Repository and database

**Files:** Create `supabase/01-setup.sql`, `README.md`, `CLAUDE.md`, `docs/superpowers/specs/2026-12-16-chess-coach-design.md`, `docs/superpowers/plans/2026-12-18-chess-coach-phase1.md`.

**Interfaces — Produces (tables):**
- `coach_settings(id int pk check id=1, code_hash text, lichess_user text, chesscom_user text)`
- `coach_tasks(id text pk, area text check in five areas, title text, detail text, url text, minutes int check 10..90, level int check 1..10, active bool default true)`
- `coach_menu(week date, task_id text references coach_tasks, core bool, position int, primary key(week, task_id))`
- `coach_logs(id uuid pk, at timestamptz default now(), week date, task_id text null, minutes int check 1..600, feel text null check in ('easy','right','hard'), note text null, source text check in ('app','checkin'))`
- `coach_checkins(id uuid pk default gen_random_uuid(), kind text check in ('nudge','review'), sent_at timestamptz, prompt text, reply text null, replied_at timestamptz null, parsed jsonb null)`
- `coach_games(id text pk /* 'lichess:<id>' | 'chesscom:<uuid>' */, site text, played_at timestamptz, speed text, rated bool, colour text, result text /* 'win'|'loss'|'draw' */, opponent text, opp_rating int, my_rating int, pgn text, url text, notes text null, review text null)`
- `coach_ratings(day date, site text, speed text, rating int, primary key(day, site, speed))`
- `coach_reviews(week date pk, summary text, focus text, hours numeric, classical int null, rapid int null)`
- `coach_import_log(at timestamptz default now(), site text, ok bool, detail text)`

**Interfaces — Produces (browser functions, all `security definer`, all raise `'wrong code'` if `coach_ok(p_code)` is false):**
- `coach_state(p_code text, p_week date) returns json` → `{ menu: [{task_id, core, position, area, title, detail, url, minutes, level}], logs: [{id, at, task_id, minutes, feel, note, source}], prev_weeks: [{week, hours, hard_or_missing_share}] /* last 2 weeks */ }`
- `coach_log(p_code text, p_id uuid, p_week date, p_task text, p_minutes int, p_feel text, p_note text) returns void` (upsert by id)
- `coach_unlog(p_code text, p_id uuid) returns void`

- [ ] **Step 1:** Create the repository with `gh api user/repos -f name=chess-coach -F private=true`, then ask Jimmy to switch it to public in Settings (needed for free GitHub Pages). Attach it with `add_repo` (push), save to project.
- [ ] **Step 2:** Create Supabase project `chess-coach` in `eu-west-2` (free; confirm cost shows £0).
- [ ] **Step 3:** Write `01-setup.sql` (tables above, RLS on, no policies; `coach_ok` copying `rota_ok`; the three functions; settings row with usernames and a placeholder code hash). Run it with `apply_migration`. Set the real code with the README's one-line `update`, using a code Jimmy chooses (he sends it in chat; never committed).
- [ ] **Step 4: Verify** with `execute_sql`: `select coach_state('wrong', current_date)` raises `wrong code`; with the right code returns `{"menu":[],"logs":[],"prev_weeks":[...]}`; `coach_log` then `coach_state` shows the row; `coach_unlog` removes it; `select * from coach_logs` via the publishable key over REST returns nothing (RLS).
- [ ] **Step 5:** Commit design copy, plan, SQL, README (layout, deploy, how to change the code) and CLAUDE.md (Jimmy's preferences from the flat-rota CLAUDE.md that apply, plus the global constraints above).

### Task 3: Daily game and rating import

**Files:** Create `supabase/functions/import/index.ts`, `supabase/functions/import/parse.ts`, `supabase/functions/import/parse.test.ts`, `supabase/functions/import/fixtures/{lichess.ndjson,chesscom.json,lichess-user.json,chesscom-stats.json}`, `supabase/02-cron.sql`.

**Interfaces — Produces:**
- `parseLichessGames(ndjson: string, me: string): GameRow[]`
- `parseChesscomGames(json: unknown, me: string): GameRow[]`
- `parseLichessRatings(userJson: unknown, day: string): RatingRow[]` (classical, rapid, puzzle)
- `parseChesscomRatings(statsJson: unknown, day: string): RatingRow[]` (rapid only)
- `importAll(fetcher: typeof fetch, db: Db, now: Date): Promise<{site: string, ok: boolean, detail: string}[]>`
- `GameRow`/`RatingRow` match `coach_games`/`coach_ratings` columns.

Fetch details: Lichess `GET https://lichess.org/api/games/user/sleepytubes1?since=<ms of last played_at or 60 days ago>&perfType=rapid,classical,blitz&pgnInJson=true&opening=true` with `Accept: application/x-ndjson`; `GET https://lichess.org/api/user/sleepytubes1`. Chess.com `GET https://api.chess.com/pub/player/sleepytubes/games/<YYYY>/<MM>` for this and last month, and `/stats`, with `User-Agent: chess-coach (personal training app)`.

- [ ] **Step 1: Failing tests** (`deno test`): `parseLichessGames` on the fixture returns rows with `id` starting `lichess:`, `result` in win/loss/draw from Jimmy's side, `speed` from `speed`; `parseChesscomGames` maps `time_class`, result codes (`win`; `checkmated|resigned|timeout|abandoned|lose` → `loss`; `agreed|repetition|stalemate|insufficient|50move|timevsinsufficient` → `draw`); `importAll` with a fetcher returning 429 for Lichess yields `{site:'lichess', ok:false}`, still imports Chess.com, and deletes nothing; running `importAll` twice on the same fixtures leaves one row per game.
- [ ] **Step 2:** Run, see them fail. **Step 3:** Implement. **Step 4:** Run, see them pass.
- [ ] **Step 5:** Deploy with `deploy_edge_function`; invoke once; verify rows in `coach_games` (expect Jimmy's recent Lichess games and his December Chess.com game) and today's ratings (classical near 1528).
- [ ] **Step 6:** `02-cron.sql`: enable `pg_cron` and `pg_net`; schedule `import` daily at 06:17 UTC via `net.http_post` with the service key read from Vault. Apply; verify `cron.job` lists it. Commit.

### Task 4: App scaffold, access code and week logic

**Files:** Create `app/` (copy flat-rota's Parcel/Tailwind/TS config, trimmed to the dependencies actually used: react, react-dom, @supabase/supabase-js, clsx, lucide-react), `app/src/config.ts`, `app/src/store.ts`, `app/src/week.ts`, `app/src/week.test.ts`, `app/src/App.tsx`, `app/src/main.tsx`.

**Interfaces — Produces:**
- `londonDate(d: Date): string` (YYYY-MM-DD in Europe/London)
- `weekStart(d: Date): string` (Monday, London)
- `hoursSummary(logs: Log[]): { minutes: number; floorMinutes: 240; bonusMinutes: number; onTrack: boolean }`
- `burnoutGuard(prev: {hours: number; hardOrMissingShare: number}[]): boolean` (true if both of the last two weeks have hours > 18, or both have share ≥ 0.5)
- `useCoachStore(): { status: 'needcode'|'checking'|'live'|'offline'; codeError: string|null; submitCode(c: string): void; menu: MenuItem[]; logs: Log[]; prevWeeks: PrevWeek[]; log(entry: NewLog): Promise<void>; unlog(id: string): Promise<void> }` — local storage key `chess-coach-code`; 15 s poll; on `wrong code` clears code and sets `codeError` to "That code didn't match."

- [ ] **Step 1: Failing tests** (Vitest): `londonDate(new Date('2026-12-20T23:30:00Z'))` = `'2026-12-20'`; `londonDate(new Date('2027-06-01T23:30:00Z'))` = `'2027-06-02'`; `weekStart(new Date('2026-12-20T12:00:00Z'))` = `'2026-12-14'`; `hoursSummary` with 300 minutes → `onTrack: true, bonusMinutes: 60`, with 120 → `onTrack: false, bonusMinutes: 0`; `burnoutGuard([{hours:19,hardOrMissingShare:0},{hours:20,hardOrMissingShare:0}])` true, `[{hours:19,…},{hours:10,…}]` false, `[{hours:5,hardOrMissingShare:0.5},{hours:6,hardOrMissingShare:0.6}]` true.
- [ ] **Step 2–4:** Fail, implement, pass. **Step 5:** `pnpm bundle` succeeds; commit.

### Task 5: Task library and baseline menus

**Files:** Create `supabase/03-library.sql`, `tools/check-links.ts` (edge function `link-check` source, deployed from `supabase/functions/link-check/index.ts`).

Library: about 40 original tasks, 6 to 10 per area, levels 3 to 7 (level 5 = pitched for a 1500 classical player), each with a working Lichess URL (puzzle themes `/training/<theme>`, `/practice/...` pages, `/analysis`, `/study/...` only if public and stable) and a finish line in `detail`. Baseline menus for weeks `2026-12-14`, `2026-12-21`, `2026-12-28` per the spec: two baseline games per week (15+15 or 30+0), tactics check in week 1, endgame check in week 2, plus area tasks to about 4 h core and extras to about 14 h.

- [ ] **Step 1:** Deploy `link-check` (takes a list of URLs, returns status codes using `HEAD` then `GET`); run it over every `url` in `03-library.sql`. **Expected:** all 200. Replace any that fail.
- [ ] **Step 2:** Apply; verify `coach_state(code, '2026-12-14')` returns a menu whose core minutes sum to 220–260 and whose areas follow the spec shares within ±10 points. Commit.

### Task 6: This week tab

**Files:** Modify `app/src/App.tsx`; create `app/src/ThisWeek.tsx`, `app/src/LogSheet.tsx`, `tools/smoke-test.cjs`.

Behaviour per spec: menu grouped by area in the fixed order above, each row with title, minutes, level dot and link (opens Lichess in a new tab); tap → bottom sheet asking minutes (chips 15/20/30/45/60/90 + custom) and feel (Easy / About right / Hard), saved via `log`; "I did something else" opens the same sheet with a note field and no task; hours bar against 4 h with bonus beyond; burnout banner text: "You've done a lot lately. How about a lighter week? Next week's menu will be shorter." when `burnoutGuard` is true; tapping a logged entry offers "Remove".

- [ ] **Step 1: Failing smoke test** (Playwright, 390×844, Supabase routes mocked like flat-rota): wrong code shows "That code didn't match."; right code shows the 2026-12-14 menu headings in order; logging 30 min "About right" on a task calls `coach_log` with `p_minutes: 30, p_feel: 'right'` and the bar reads "0.5 h of 4 h"; logging 240 more shows "On track" and 270 total shows "+0.5 h bonus"; mocked `prev_weeks` with 19 h and 20 h shows the burnout banner; no page errors.
- [ ] **Step 2–4:** Fail, implement, pass.
- [ ] **Step 5:** `pnpm deploy` copies `bundle.html` to `../index.html`; enable GitHub Pages (main, root) via `gh api -X POST repos/jimmymozzer/chess-coach/pages`; commit and push; open the live URL with a check (fetch returns 200 and contains the app title "Chess training").
- [ ] **Step 6:** Jimmy opens the URL on his phone, adds it to the Home Screen, enters the code. He confirms it shows this week's menu.

### Task 7: Scheduled check-ins

**Files:** Create `docs/checkin-runbook.md`.

The runbook is what every scheduled run reads first. It fixes: the SQL to check "logged today" (`select count(*) from coach_logs where (at at time zone 'Europe/London')::date = <London today>`); exact message text per spec (nudge: three questions; review: two questions plus summary of hours, what went well, one focus, app link); how to store a check-in (`coach_checkins` row on send; reply and `parsed` on reply); parsing rules (each activity → `coach_logs` row with `source='checkin'`, task matched to this week's menu by title or area, minutes only if stated, feel only if stated; otherwise no log row, raw reply kept); Sunday review steps (invoke `import`, write `coach_reviews` row, write next week's `coach_menu` from the library using levels adjusted by that week's feel answers in each area: two or more "easy" → +1 level, two or more "hard" → −1, shrink to core-only if `burnoutGuard`); in baseline week 3 write the starting profile into `coach_reviews.summary`; never chase an unanswered check-in.

- [ ] **Step 1:** Write the runbook; commit.
- [ ] **Step 2:** Create two recurring scheduled tasks, both `persistent_session_id` = the check-in thread, `connectors: ["Supabase"]`: "Chess nudge" `CRON_TZ=Europe/London 13 17 * * 1,3,5`; "Chess weekly review" `CRON_TZ=Europe/London 13 17 * * 0`. Prompt: "Follow docs/checkin-runbook.md in jimmymozzer/chess-coach for a <nudge|weekly review>."
- [ ] **Step 3: Verify** with a one-off run of each 5 minutes ahead (Saturday 19 December): the nudge skips when a test log for today exists and posts when it does not; replying "30 min rook endings, felt hard" creates one `coach_logs` row (30, `hard`, endgames task or null task with that note); the review posts a summary and writes a `coach_menu` for `2026-12-21`. Delete the test log and test check-in rows afterwards.
- [ ] **Step 4:** Tell Jimmy the schedule in UK time and that the first live review is Sunday 20 December at 17:13.
