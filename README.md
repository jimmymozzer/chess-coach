# Chess coach

A phone app for Jimmy's chess training programme: this week's task menu, hours logged against a 4-hour floor,
and a daily import of his Lichess and Chess.com games. Scheduled Claude check-ins send nudges and a weekly
review, and write his replies into the database.

Live at **https://jimmymozzer.github.io/chess-coach/** (once GitHub Pages is switched on for `phase1` / root).

## Layout

```
index.html            the live page (one self-contained bundle; GitHub Pages serves this)
app/                  source: React + TypeScript + Tailwind, bundled with Parcel into one HTML file
  src/                App, ThisWeek, LogSheet, store (Supabase), week maths (Europe/London), config
supabase/
  01-setup.sql        tables, RLS, access-code check and the coach_* browser functions
  02-cron.sql         pg_cron schedule for the daily import
  03-library.sql      the task library (generated, do not hand-edit)
  library.ts          the task library source
  functions/import/   edge function: Lichess and Chess.com games and ratings
  functions/link-check/
tools/                smoke test, library generator, menu and link checks
docs/                 check-in runbook, design spec and plan under docs/superpowers/
```

## Build and deploy

```
cd app
pnpm install
pnpm run deploy       # bundles to app/bundle.html and copies it to ../index.html
cd .. && git add -A && git commit -m "..." && git push
```

Use `pnpm run deploy`: `pnpm deploy` without `run` is a different built-in pnpm command.

## Tests

```
cd app && pnpm exec vitest run
NODE_PATH=$(npm root -g) node tools/smoke-test.cjs     # from the repo root, after a bundle
deno test --allow-read supabase/functions/import/parse.test.ts
deno run --allow-read tools/check-menus.ts
```

The task library is edited in `supabase/library.ts` and regenerated with
`deno run --allow-read --allow-write tools/gen-library.ts`.

## Database

Supabase project `chess-coach` (id `kovitqcdtbxyfvdqmsnu`, London). RLS is on with no policies, so the
browser can only call the `security definer` `coach_*` functions, and each checks the access code first.
The code is stored only as a bcrypt hash. It is never in this repo.

Status at 18 Dec 2026:
- `01-setup.sql` applied (with a discarded random code hash, so set the real code below).
- `03-library.sql` applied.
- `02-cron.sql` and the `import` edge function were deployed on 18 Dec 2026.

### Set or change the access code

In the Supabase dashboard, open SQL editor and run this, replacing `<YOUR_CODE>` with the code you choose. Use a long passphrase: four or more random words, or at least 12 characters. The app is public, so a short PIN could be guessed.

```sql
update public.coach_settings
set code_hash = extensions.crypt('<YOUR_CODE>', extensions.gen_salt('bf', 10))
where id = 1;
```

The phone asks for the code once and keeps it. A wrong or changed code clears it and asks again.

## Check-ins

Scheduled tasks in the Claude project. Each run is a fresh thread that follows `docs/checkin-runbook.md`.
Nudges go out Monday, Wednesday and Friday at 17:13 UK time, and the review on Sunday at 17:13 UK time.
