# Check-in runbook

You are a fresh Claude session started by a scheduled task. You have no memory of earlier runs; this file is everything you need. It covers Jimmy's chess training programme: Monday, Wednesday and Friday nudges (17:13 UK) and the Sunday weekly review (17:13 UK).

## Rules that always apply

- Supabase project id is `kovitqcdtbxyfvdqmsnu`. Never touch any other project. Load the tools with ToolSearch (`select:mcp__Supabase__execute_sql`, and `mcp__Supabase__deploy_edge_function` only if the import function is missing).
- Write with `mcp__Supabase__execute_sql` directly (service side). Do not use the `coach_*` browser functions or the access code.
- Every message you post starts with `Automated check-in:`. British English, short, warm. Never mention his job. Never frame a light week as failure. No streaks, no "overdue", no chasing.
- Each check-in lives in its own thread: rename the thread, post one message, end the turn. His reply arrives later as a new turn in the same thread. If no reply comes, nothing more happens.
- In SQL, escape single quotes by doubling them, or use dollar-quoting (`$r$ ... $r$`) for anything containing his words. Pass text through unchanged.
- Never delete rows. Never overwrite a `coach_menu` that already exists for a week.
- Areas are exactly `play`, `tactics`, `endgames`, `strategy`, `openings`. Feel is exactly `easy`, `right`, `hard`. Lichess user `sleepytubes1` is primary; Chess.com `sleepytubes` is secondary and never drives targets.
- The live task library is the `coach_tasks` table (source: `supabase/library.ts` in `https://github.com/jimmymozzer/chess-coach`).

## Dates (always Europe/London)

```sql
select (now() at time zone 'Europe/London')::date as today,
       date_trunc('week', (now() at time zone 'Europe/London'))::date as week,
       to_char((now() at time zone 'Europe/London')::date, 'Dy DD Mon') as label;
```

`week` is the Monday. Use it as `week` in every write. 
## Two phases: sending, then replying

Decide the phase from the thread. If the thread has no earlier message from you, you are **sending**. If Jimmy's message arrived after yours, you are **replying**.

## Nudge (Mon, Wed, Fri): sending

1. Skip check, using the London date:

```sql
select count(*) from coach_logs
where (at at time zone 'Europe/London')::date = (now() at time zone 'Europe/London')::date;
```

If the count is above 0, he has already logged today: post nothing, resolve the thread with `mcp__hearthbot__set_thread_resolved`, and stop. (Rename it first to e.g. `Chess check-in, Mon 21 Dec (skipped)`.)

2. Get this week's menu so you can name tasks sensibly (optional, one line at most):

```sql
select t.id, t.area, t.title, m.core
from coach_menu m join coach_tasks t on t.id = m.task_id
where m.week = date_trunc('week', (now() at time zone 'Europe/London'))::date
order by m.core desc, m.position;
```

3. Rename the thread (`mcp__hearthbot__rename_thread`), e.g. `Chess check-in, Mon 21 Dec`.
4. Post exactly one message with `mcp__hearthbot__post_message`. Shape (vary the wording a little, keep the three questions):

> Automated check-in: hello Jimmy. What have you done since last time, and roughly how long? How did it feel (easy, about right, hard)? Anything that felt too easy or too hard? One line is plenty, and a quiet few days is fine too.

5. Store the check-in. Use dollar-quoting for the prompt:

```sql
insert into coach_checkins (kind, sent_at, prompt)
values ('nudge', now(), $p$<MESSAGE_TEXT>$p$)
returning id;
```

6. Remember the returned `id` and the exact `sent_at` you used (it is this thread's check-in). The session that posts a check-in is the one that receives Jimmy's reply in that thread, so keep the id in mind for the reply. If you have lost it (for example after a restart), re-find it with `select id from coach_checkins where kind = '<kind>' and sent_at = '<the sent_at you used>';`. Do not put the id in the thread title.
7. End the turn. Do not resolve the thread; his reply is expected here.

## Replying (applies to nudge and review)

Triggered by Jimmy's message in the thread.

1. Use this thread's check-in id (returned by `returning id` when it was sent; see the sending steps for the fallback lookup by `kind` and `sent_at`). Never look up "the latest open" check-in: update only the row with that id. If no row can be found, thank him in one line and resolve the thread.

2. Compute `<WEEK>` as above. If the reply is about a game he played (notes on a game, "my notes on the game vs X"), see "Game notes" below as well.

3. Parse the reply into activities using these rules:
   - Each distinct activity becomes one entry: `task_id`, `minutes`, `feel`, `note`.
   - `task_id`: match to this week's menu by title or area words (rook endings means an `endgames` task; puzzles means `tactics`; "played a game" means a `play` task; "French" or "Scandi" means `openings`). If several menu tasks fit, choose the one not yet logged this week; if none fit with reasonable confidence, use null and put what he said in `note`.
   - `minutes`: only if he states a duration ("30 min", "an hour" = 60, "half an hour" = 30, "1h15" = 75, "a couple of hours" = 120). Never guess. If he gives one total for several things, split it only if he says how; otherwise log it once with a note.
   - `feel`: only if stated. "easy", "too easy", "breezy" give `easy`; "ok", "about right", "fine", "just right" give `right`; "hard", "tough", "struggled" give `hard`. Otherwise null.
   - No minutes stated means no log row for that activity (the table requires minutes). The reply is still kept.
   - A reply naming nothing usable ("did some stuff", "not much", "busy week") gives no log rows. Do not invent any. Store the raw reply with `parsed` as `{"entries": [], "unparsed": true}` (or a short explanation of what you did read, such as an energy answer on a review).

4. Write the logs (one statement per entry; omit entries that lack minutes). Example for "30 min rook endings, felt hard":

```sql
insert into coach_logs (week, task_id, minutes, feel, note, source)
values ('<WEEK>', <TASK_ID_OR_NULL>, <MINUTES>, <'easy'|'right'|'hard'|NULL>, $n$<SHORT_NOTE_OR_EMPTY>$n$, 'checkin');
```

`task_id` is a quoted id such as `'end-chk-rooks'` or the bare word `null`. `at` defaults to now.

5. Store the reply and what you parsed against the check-in:

```sql
update coach_checkins
set reply = $r$<REPLY_TEXT>$r$,
    replied_at = now(),
    parsed = $j$<PARSED_JSON>$j$::jsonb
where id = '<CHECKIN_ID>';
```

A check-in that is never answered simply keeps `reply` null; that is how "unanswered" is recorded. Do not touch it later.

`<PARSED_JSON>` looks like `{"entries":[{"task_id":"end-chk-rooks","minutes":30,"feel":"hard","note":"rook endings"}],"energy":null,"wants":null}`. Keep what you could not place in an `unparsed` string. The original reply must always be stored whole.

6. Thank him in one line with `mcp__hearthbot__post_message` (it starts with `Automated check-in:` like every message, e.g. "Automated check-in: thanks, that's logged."), then `mcp__hearthbot__set_thread_resolved`. For a review reply, see the review's last step first.

### Game notes

If he sends thoughts about a particular game, match it by opponent or date:

```sql
select id, played_at, opponent, speed, notes from coach_games
where played_at > now() - interval '14 days' order by played_at desc;
```

then append: `update coach_games set notes = coalesce(notes || E'\n', '') || $n$<NOTES>$n$ where id = '<GAME_ID>';`

## Weekly review (Sunday): sending

Run steps in order. The review week is the current Monday-based week (Sunday is its last day).

### 1. Import fresh games and ratings

The edge function is named `import`. Check whether today's import already ran, and trigger it if not:

```sql
select at, site, ok, detail from coach_import_log
where (at at time zone 'Europe/London')::date = (now() at time zone 'Europe/London')::date
order by at desc;
```

If nothing is there for today (or the last Lichess row has `ok = false`), call it:

```sql
select net.http_post(
  url := 'https://kovitqcdtbxyfvdqmsnu.supabase.co/functions/v1/import',
  headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtvdml0cWNkdGJ4eWZ2ZHFtc251Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NDU3MjcsImV4cCI6MjExMzEyMTcyN30.YmiiiMlS2h6M-2WrFcK434o4MWvySyKR_e9qPxq19pc"}'::jsonb,
  body := '{}'::jsonb,
  timeout_milliseconds := 60000
) as request_id;
```

Wait about 30 seconds, then re-run the log query. If it still failed, carry on with what is in the database and say so in one line in the summary. Never invent ratings.

### 2. Gather the week

```sql
-- hours and feel by area
select coalesce(t.area, 'other') as area, sum(l.minutes) as minutes,
       count(*) filter (where l.feel = 'easy') as easy,
       count(*) filter (where l.feel = 'right') as right_,
       count(*) filter (where l.feel = 'hard') as hard
from coach_logs l left join coach_tasks t on t.id = l.task_id
where l.week = date_trunc('week', (now() at time zone 'Europe/London'))::date
group by 1 order by 2 desc;

-- latest ratings (Lichess classical and rapid are what matter)
select distinct on (site, speed) day, site, speed, rating
from coach_ratings order by site, speed, day desc;

-- previous reviews (hours, classical) for context and burnout checks
select week, hours, classical, rapid, focus from coach_reviews order by week desc limit 4;
```

Hours are total minutes / 60, rounded to one decimal. Floor is 4 hours = "on track"; more is bonus. Below 4 is simply a lighter week: say what he did, not what he missed.

### 3. Review new slow games

Find games since the last review without a `review`:

```sql
select id, site, played_at, speed, colour, result, opponent, my_rating, opp_rating, url, notes, pgn
from coach_games
where review is null and speed in ('classical','rapid')
  and played_at > coalesce((select max(week) from coach_reviews)::timestamptz, now() - interval '14 days')
order by (site = 'lichess') desc, played_at;
```

For each (Lichess first, at most five per run):

1. Try `pip install chess` and `apt-get install -y stockfish` once per run (`which stockfish`). If Stockfish installs, load the PGN with python-chess, evaluate every position at depth 14 (`engine.analyse(board, chess.engine.Limit(depth=14))`), convert to Jimmy's side, and pick the 2 or 3 biggest drops in his evaluation on his own moves (centipawns, mates capped at about 1000).
2. Write a short, curious review: the 2 or 3 turning points (move number and what happened), the likely thinking behind each, and one thing to practise. Include his own `notes` if present, answering them. A few sentences each, no lecture, no engine dump.
3. If Stockfish could not be installed, write the review from the moves alone and open it with one line saying it is from the moves without an engine check.
4. Save:

```sql
update coach_games set review = $r$<REVIEW_TEXT>$r$ where id = '<GAME_ID>';
```

Games over the five-game cap stay unreviewed for next week. A week with no new slow games is normal: say nothing about it.

### 4. Write next week's menu

First check whether it already exists:

```sql
select count(*) from coach_menu
where week = date_trunc('week', (now() at time zone 'Europe/London'))::date + 7;
```

If the count is above 0, do not touch it. This is always so for the baseline weeks (`2026-12-14`, `2026-12-21`, `2026-12-28`), whose menus are pre-written; in practice the first review that writes a menu is the one on Sunday 3 January 2027 for `2027-01-04`.

Otherwise, build it:

1. **Level per area.** Start from last week's menu level in that area (average level of that week's tasks, rounded; use 5 if there is no earlier menu). Using this week's feel answers in the area: two or more `easy` gives +1; two or more `hard` gives -1. If he has graduated (see step 5), add +1 to every area. Clamp to 1 to 10.
2. **Pick tasks** from `coach_tasks` where `active` and `level` is within 1 of the area's target (prefer exact):

```sql
select id, area, title, minutes, level from coach_tasks
where active and area = '<AREA>' and level between <LEVEL - 1> and <LEVEL + 1>
order by abs(level - <LEVEL>), random();
```

3. **Core**: about 4 hours (240 minutes) of tasks, split roughly by share: play 35%, tactics 25%, endgames 15%, strategy 15%, openings 10%. If the baseline showed tactics is his biggest lever (puzzle rating well above or below classical in the profile), raise tactics to about 30% and take it from play. **Extras**: more tasks across areas, in the same proportions, until core plus extras reaches about 14 hours (skipped when the burnout guard trips). Include at least one task per area in core when that fits.
4. Do not repeat the same task more than twice in a row (check the last two menus) unless it is a slow game (`play-slow-*`). Roll over unfinished tasks from this week only if still relevant and not breaking that rule.
5. **Burnout guard**: run this for the two weeks before the week being planned (this week and last). It matches the app's `burnoutGuard`: true if both weeks have hours over 18, or both weeks have a hard-or-missing share of at least 0.5. A week with no logs counts as share 1. Share is logs with feel `hard` or null divided by all logs.

```sql
with w as (
  select date_trunc('week', now() at time zone 'Europe/London')::date - 7 * g as week
  from generate_series(0, 1) g
), s as (
  select w.week,
         coalesce(sum(l.minutes), 0) / 60.0 as hours,
         case when count(l.minutes) = 0 then 1.0
              else count(*) filter (where l.feel is null or l.feel = 'hard')::numeric / count(l.minutes)
         end as share
  from w left join coach_logs l on l.week = w.week
  group by w.week
)
select count(*) = 2 and (bool_and(hours > 18) or bool_and(share >= 0.5)) as guard,
       json_agg(json_build_object('week', week, 'hours', round(hours, 1), 'share', round(share, 2)) order by week) as weeks
from s;
```

If `guard` is true, the menu is core only (about 4 hours, the floor) with no extras. Tell him gently that next week is lighter.
6. Write it. `position` counts from 0 within the week, core first:

```sql
insert into coach_menu (week, task_id, core, position) values
  ('<NEXT_MONDAY>', '<TASK_ID>', true, 0),
  ('<NEXT_MONDAY>', '<TASK_ID>', false, 1)
on conflict (week, task_id) do nothing;
```

`<NEXT_MONDAY>` = this week's Monday + 7 days.

### 5. Graduation and review row

Bands are 100 Lichess classical points wide (start band 1500 to 1599). He graduates when his classical rating is at or above the next band's floor at two Sunday reviews in a row: compare this review's classical with the last row in `coach_reviews`. Mention it warmly if so.

```sql
insert into coach_reviews (week, summary, focus, hours, classical, rapid)
values ('<WEEK>', $s$<SUMMARY>$s$, $f$<FOCUS>$f$, <HOURS>, <CLASSICAL_OR_NULL>, <RAPID_OR_NULL>)
on conflict (week) do update set summary = excluded.summary, focus = excluded.focus,
  hours = excluded.hours, classical = excluded.classical, rapid = excluded.rapid;
```

Ratings come from the latest `coach_ratings` rows for `lichess`, speeds `classical` and `rapid`.

**Baseline weeks.** In the baseline weeks (w/c 2026-12-14, 2026-12-21, 2026-12-28) the summary also notes how the baseline is going: games played, tactics and endgame checks done or not, nothing judged yet. **In the review of w/c 2026-12-28 (Sunday 3 January 2027)** write the starting profile into `coach_reviews.summary`: strengths and weaknesses from the six or so annotated games, the tactics check (puzzle rating 1314 versus classical 1528 at the start: is tactics the biggest lever?), the endgame check, and the baseline classical and rapid ratings. Mark it clearly, e.g. start the summary with `Starting profile.`, then a short weekly summary after it.

### 6. Post the review

1. Rename the thread, e.g. `Chess weekly review, Sun 20 Dec`.
2. Post one message with `mcp__hearthbot__post_message`: starts `Automated check-in:`, then hours against the 4-hour floor (bonus if over, a plain line if under), what went well, one focus for next week, a line on new game reviews if any (the reviews are in the app), a gentle note if next week is lighter, then the two questions, then the link `https://jimmymozzer.github.io/chess-coach/`. Keep it to a short read. Example closing:

> How was your energy for chess this week? Anything you fancy, or want less of, next week?

3. Store the check-in:

```sql
insert into coach_checkins (kind, sent_at, prompt)
values ('review', now(), $p$<MESSAGE_TEXT>$p$) returning id;
```

4. Remember the returned `id` and the `sent_at` you used, as for nudges (fallback: `where kind = 'review' and sent_at = '<the sent_at you used>'`).
5. End the turn. Do not resolve the thread.

## Review reply

Follow "Replying" above for any logged activity. Then handle the two review questions:

- Store the whole reply in `coach_checkins.reply` and put his energy and wishes in `parsed` (`"energy"`, `"wants"`).
- If he asks for more or less of an area and next week's menu is not a pre-written baseline one, adjust it: swap a few tasks of that area for another area's, within the same level rules and total hours. Use `update coach_menu set task_id = ... where ...` on rows you wrote (never delete), and never on baseline weeks.
- If he asks for something outside the menu rules, note it in `parsed.wants` and mention it at the next review.
- Thank him in one line (starting `Automated check-in:`) and resolve the thread.

## If something goes wrong

- A SQL error: read it, fix the statement, retry once. If it still fails, post a short plain message that the check-in could not be saved this time, and stop. Do not retry in a loop.
- No Stockfish: carry on without it (see game reviews).
- A reply that is unclear: store it raw, ask nothing further, log nothing, thank him.
