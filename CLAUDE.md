# Chess coach

Jimmy's chess training programme: a phone app plus scheduled Claude check-ins. Live at
**https://jimmymozzer.github.io/chess-coach/**. See README.md for layout, deploy and tests.
Phase 1 is the this-week menu, logging, import and check-ins. Phase 2 (by 3 Jan 2027) adds Progress,
Games and Journal tabs, Stockfish reviews and graduation display.

## How Jimmy wants changes handled

- Apply a change straight away and in full. Don't defer part of it or quietly skip it. If it would affect
  something already logged, ask first.
- Write in British English, plainly. Lead with the answer.
- After any change: build, check it, deploy, and tell him in a line or two what changed.

## Global constraints

- British English in all UI copy. Never mention Jimmy's job anywhere.
- No streaks, no red or "overdue" states, no wording that frames a light week as failure.
- Weeks start Monday, computed in `Europe/London`. "Today" for the check-in skip rule is the London date.
- Floor 4 hours a week is "on track"; time beyond it shows as bonus. Burnout guard: over 18 hours a week
  for two consecutive weeks, or two weeks of feel answers mostly "hard" or missing.
- Five areas, exactly: `play` (Play and review), `tactics`, `endgames`, `strategy`, `openings`.
- Feel values, exactly: `easy`, `right`, `hard` (shown as "Easy", "About right", "Hard").
- Lichess user `sleepytubes1` is primary. Chess.com user `sleepytubes` is secondary and never drives targets.
- The repo holds code only. The publishable key may be committed; never the access code, a service key or
  personal data.
- Every check-in message starts with "Automated check-in:".

## Build and deploy

```
cd app && pnpm install && pnpm run deploy     # not `pnpm deploy`, which is a different pnpm command
cd .. && git add -A && git commit -m "..." && git push
```

GitHub Pages serves `index.html` from `phase1` (the default branch) / root. Tests: `pnpm exec vitest run` in `app/`;
`NODE_PATH=$(npm root -g) node tools/smoke-test.cjs` from the root after a bundle;
`deno test --allow-read supabase/functions/import/parse.test.ts`;
`deno run --allow-read tools/check-menus.ts`.

## Data

Supabase project `chess-coach`, id `kovitqcdtbxyfvdqmsnu`, London. Never touch any other project.
The browser only calls `security definer` functions (`coach_state`, `coach_log`, `coach_unlog`) that check
the access code; RLS is on with no policies. The code is a bcrypt hash in `coach_settings`, never in the repo.

Tables: `coach_settings`, `coach_tasks`, `coach_menu`, `coach_logs`, `coach_checkins`, `coach_games`,
`coach_ratings`, `coach_reviews`, `coach_import_log`.

To set or change the code, Jimmy runs this in the Supabase dashboard SQL editor (`<YOUR_CODE>` is his to
replace with a long passphrase of four or more random words, and he never pastes the real code into chat or a file):
`update public.coach_settings set code_hash = extensions.crypt('<YOUR_CODE>', extensions.gen_salt('bf', 10)) where id = 1;`

Applied so far: `01-setup.sql` (18 Dec 2026, with a discarded random code hash) and `03-library.sql`
(18 Dec 2026). `04-fixes.sql` (final-review fixes: `coach_reviews.band`, null share for empty weeks, `coach_ok` revoked from the API) is written; see git log for when it was applied. `02-cron.sql` (daily import at 06:17 UTC) and the `import` edge function were deployed on 18 Dec 2026.

## Task library

Edit `supabase/library.ts`, then regenerate `03-library.sql` with
`deno run --allow-read --allow-write tools/gen-library.ts`. Never hand-edit the generated SQL. Check with
`deno run --allow-read tools/check-menus.ts`.

## Check-ins

Scheduled tasks in the Claude project, each run a fresh thread that follows `docs/checkin-runbook.md`.
Nudges Mon/Wed/Fri 17:13 and the review Sunday 17:13, UK time. Check-ins write with SQL on the service side
and never use the access code. A reply that names no minutes is stored raw with `parsed` null and no log row.

## Import

The `import` edge function, run daily by pg_cron, upserts games on `id` (`lichess:<id>`, `chesscom:<uuid>`),
so a repeat import gives one row. A 429 from Lichess or a 403 from Chess.com (no User-Agent) is logged in
`coach_import_log`, existing rows are kept, and it retries the next day.
