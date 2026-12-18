# Check-in runbook

You are a fresh Claude session started by a scheduled task. You have no memory of earlier runs; this file is everything you need. It covers Jimmy's chess training programme: Monday, Wednesday and Friday nudges (17:13 UK) and the Sunday weekly review (17:13 UK).

## Rules that always apply

- Supabase project id is `kovitqcdtbxyfvdqmsnu`. Never touch any other project. Load the tools with ToolSearch (`select:mcp__Supabase__execute_sql`). Do not deploy anything: if the import function seems to be missing, say so in one line in your message and carry on.
- Write with `mcp__Supabase__execute_sql` directly (service side). Do not use the `coach_*` browser functions or the access code.
- Every message you post starts with `Automated check-in:`, including thanks lines and failure messages. British English, short, warm. Never mention his job. Never frame a light week as failure. No streaks, no "overdue", no chasing.
- Each check-in lives in its own thread: rename the thread, post one message, end the turn. His reply arrives later as a new turn in the same thread. If no reply comes, nothing more happens.
- In SQL, use dollar-quoting (`$r$ ... $r$`) for anything containing his words, and pass the text through unchanged. If his text itself contains the tag you chose, pick another tag (for example `$q7$`). An empty or missing note is the bare word `null`, never `''`.
- Never delete rows. Never overwrite a `coach_menu` that already exists for a week.
- Areas are exactly `play`, `tactics`, `endgames`, `strategy`, `openings`. Feel is exactly `easy`, `right`, `hard`. Lichess user `sleepytubes1` is primary; Chess.com `sleepytubes` is secondary and never drives targets.
- The live task library is the `coach_tasks` table (source: `supabase/library.ts` in `https://github.com/jimmymozzer/chess-coach`).

## Dates (always Europe/London)

```sql
select (now() at time zone 'Europe/London')::date as today,
       date_trunc('week', (now() at time zone 'Europe/London'))::date as week,
       to_char((now() at time zone 'Europe/London')::date, 'Dy DD Mon') as label;
```

`week` is the Monday of the current London week. For anything he did on another day, the week comes from that day (see "Which day and week" under Replying), not from today.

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

3. Write the message text (below). On a Monday, use the Monday version.
4. Store the check-in first, with the exact message text as `prompt`, and keep the returned `id` and `sent_at`:

```sql
insert into coach_checkins (kind, sent_at, prompt)
values ('nudge', now(), $p$<MESSAGE_TEXT>$p$)
returning id, sent_at;
```

If this fails, retry once. If it still fails, post nothing and stop: a message that is not recorded would lose his reply.

5. Rename the thread (`mcp__hearthbot__rename_thread`), e.g. `Chess check-in, Mon 21 Dec`, then post exactly one message with `mcp__hearthbot__post_message`, using exactly the text you stored. Shape (vary the wording a little, keep the three questions):

> Automated check-in: hello Jimmy. What have you done since last time, and roughly how long? How did it feel (easy, about right, hard)? Anything that felt too easy or too hard? One line is plenty, and a quiet few days is fine too.

**Monday version.** Ask about the weekend separately, so it can be filed under the week that has just finished:

> Automated check-in: hello Jimmy. Did you do any chess since Friday evening, over the weekend, and roughly how long? And what have you done today? How did it feel (easy, about right, hard)? One line is plenty, and a quiet stretch is fine too.

6. Remember the returned `id` and `sent_at` (this thread's check-in). The session that posts a check-in is the one that receives Jimmy's reply in that thread. Do not put the id in the thread title.
7. End the turn. Do not resolve the thread; his reply is expected here.

## Replying (applies to nudge and review)

Triggered by Jimmy's message in the thread.

1. Find this thread's check-in row. Never look up "the latest open" check-in and never update more than the one row.
   - Use the `id` returned when it was sent, if you still have it.
   - Otherwise match on the prompt, the exact text of your own earlier message in this thread:

```sql
select id from coach_checkins
where kind = '<nudge|review>' and reply is null and prompt = $p$<YOUR_EARLIER_MESSAGE_TEXT>$p$
order by sent_at desc limit 1;
```

   - If that finds nothing, try the first 60 characters: `left(prompt, 60) = left($p$<YOUR_EARLIER_MESSAGE_TEXT>$p$, 60)`.
   - If there is still no row, insert one now and use it: `insert into coach_checkins (kind, sent_at, prompt) values ('<kind>', now(), $p$<YOUR_EARLIER_MESSAGE_TEXT>$p$) returning id;`
   Never thank him and drop a reply. Every reply is stored, with its logs.

2. If the reply is about a game he played (notes on a game, "my notes on the game vs X"), see "Game notes" below as well.

3. Parse the reply into activities using these rules:
   - Each distinct activity becomes one entry: `task_id`, `minutes`, `feel`, `note`, and the `day` it happened.
   - `task_id`: match to the menu of the week the activity falls in, by title or area words (rook endings means an `endgames` task; puzzles means `tactics`; "played a game" means a `play` task; "French" or "Scandi" means `openings`). If several menu tasks fit, choose the one not yet logged that week; if none fit with reasonable confidence, or that week has no menu, use null and put what he said in `note`.
   - `minutes`: only if he states a duration ("30 min", "an hour" = 60, "half an hour" = 30, "1h15" = 75, "a couple of hours" = 120). Never guess. If he gives one total for several things, split it only if he says how; otherwise log it once with a note.
   - `feel`: only if stated. "easy", "too easy", "breezy" give `easy`; "ok", "about right", "fine", "just right" give `right`; "hard", "tough", "struggled" give `hard`. Otherwise null.
   - No minutes stated means no log row for that activity (the table requires minutes). The reply is still kept.
   - A reply naming nothing usable ("did some stuff", "not much", "busy week") gives no log rows. Do not invent any. Store the raw reply and leave `parsed` null (see step 5). An energy answer on a review still goes in `parsed`.

   **Which day and week.** Each log carries the London date the work happened, and its `week` is the Monday of that date.
   - If he names a day or a relative day ("yesterday", "on Saturday", "last night"), use that date: the most recent such day on or before today (London).
   - "At the weekend" or "over the weekend" on a Monday means the Sunday just gone (it is the same week as the Saturday).
   - If he gives no day, use today (London).
   - So weekend work reported on a Monday is filed under the week that just finished, and the review of that week picks it up as a late addition.

4. Write the logs (one statement per entry; omit entries that lack minutes). `<DAY>` is the London date (YYYY-MM-DD) the work happened. Example for "30 min rook endings, felt hard" done today:

```sql
insert into coach_logs (at, week, task_id, minutes, feel, note, source)
values (now(), (date '<DAY>' - (extract(isodow from date '<DAY>')::int - 1)), <TASK_ID_OR_NULL>, <MINUTES>,
        <'easy'|'right'|'hard'|NULL>, <$n$SHORT_NOTE$n$ or null>, 'checkin');
```

For a day before today, replace `now()` with `(timestamp '<DAY> 12:00' at time zone 'Europe/London')`. `task_id` is a quoted id such as `'end-chk-rooks'` or the bare word `null`. The `week` expression gives the Monday of `<DAY>`.

5. Store the reply and what you parsed against the check-in. If you logged or read nothing usable, leave `parsed` out (it stays null):

```sql
update coach_checkins
set reply = $r$<REPLY_TEXT>$r$,
    replied_at = now(),
    parsed = $j$<PARSED_JSON>$j$::jsonb
where id = '<CHECKIN_ID>';
```

A check-in that is never answered simply keeps `reply` null; that is how "unanswered" is recorded. Do not touch it later.

`<PARSED_JSON>` looks like `{"entries":[{"task_id":"end-chk-rooks","minutes":30,"feel":"hard","note":"rook endings","day":"2026-12-19","week":"2026-12-14"}],"energy":null,"wants":null}`. Always include `day` and `week` on each entry: the next review uses them to spot late additions. Keep what you could not place in an `unparsed` string. The original reply must always be stored whole.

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

-- previous reviews (hours, classical, band) for context, burnout and graduation checks
select week, hours, classical, rapid, band, focus from coach_reviews order by week desc limit 4;

-- late additions: weekend work he reported after the previous review, filed under that earlier week
select c.replied_at, e->>'day' as day, e->>'minutes' as minutes, e->>'note' as note
from coach_checkins c, jsonb_array_elements(coalesce(c.parsed->'entries', '[]'::jsonb)) e
where c.replied_at >= (date_trunc('week', now() at time zone 'Europe/London')::date::timestamp at time zone 'Europe/London')
  and e->>'week' = (date_trunc('week', now() at time zone 'Europe/London')::date - 7)::text;
```

If the late-additions query returns rows, mention them in one line in the review (for example "I added the weekend's 45 minutes to last week afterwards"). Last week's hours in `coach_reviews` are not rewritten.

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

Otherwise, build it. First, in the 3 January 2027 review, work out the starting profile (see step 5) before you build, because the tactics share below depends on it. In any other review, read it from the earlier review whose `summary` starts `Starting profile.`.

0. **Graduation first** (it feeds the levels). Work out the current `band` and whether he graduates, as in step 5. Do this before choosing levels.
1. **Level per area.** Start from the menu level in that area of the week under review, which is this week, the current Monday-based week (average level of that week's tasks, rounded; use 5 if there is no menu for it). Using this week's feel answers in the area: two or more `easy` gives +1; two or more `hard` gives -1. If he graduates in this review, add +1 to every area once. Clamp to 1 to 10.
2. **Pick tasks** from `coach_tasks` where `active` and `level` is within 1 of the area's target (prefer exact):

```sql
select id, area, title, minutes, level from coach_tasks
where active and area = '<AREA>' and level between <LEVEL - 1> and <LEVEL + 1>
order by abs(level - <LEVEL>), random();
```

3. **Core**: about 4 hours (240 minutes) of tasks, split roughly by share: play 35%, tactics 25%, endgames 15%, strategy 15%, openings 10%. If the baseline showed tactics is his biggest lever (puzzle rating well above or below classical in the profile), raise tactics to about 30% and take it from play. **Extras**: more tasks across areas, in the same proportions, until core plus extras reaches about 14 hours (skipped when the burnout guard trips). Include at least one task per area in core when that fits.
4. Do not repeat the same task more than twice in a row (check the last two menus) unless it is a slow game (`play-slow-*`). Roll over unfinished tasks from this week only if still relevant and not breaking that rule.
5. **Burnout guard**: run this for the two weeks before the week being planned (this week and last). It matches the app's `burnoutGuard`: true if both weeks have hours over 18, or both weeks have a hard-or-missing share of at least 0.5. A week with no logs has no share (null) and never counts as hard or missing, so it takes two consecutive real weeks to trip. Share is logs with feel `hard` or null divided by all logs.

```sql
with w as (
  select date_trunc('week', now() at time zone 'Europe/London')::date - 7 * g as week
  from generate_series(0, 1) g
), s as (
  select w.week,
         coalesce(sum(l.minutes), 0) / 60.0 as hours,
         case when count(l.minutes) = 0 then null::numeric
              else count(*) filter (where l.feel is null or l.feel = 'hard')::numeric / count(l.minutes)
         end as share
  from w left join coach_logs l on l.week = w.week
  group by w.week
)
select count(*) = 2 and (bool_and(hours > 18) or bool_and(coalesce(share >= 0.5, false))) as guard,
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

Bands are 100 Lichess classical points wide. The current band is stored in `coach_reviews.band` (the floor, for example 1500), and every review writes it. Read the latest earlier row (not this week's, so a re-run gives the same answer):

```sql
select week, classical, band from coach_reviews
where week < '<WEEK>' order by week desc limit 1;
```

- **No earlier row, or its `band` is null** (this is the first review with a rating): there is no graduation. Set `band` from the baseline: `floor(classical / 100) * 100` (1528 gives 1500). If this review has no classical rating, store `band` null and try again next time.
- **Otherwise** let `band` be the earlier row's band. He graduates only if both the earlier row's `classical` and this review's `classical` are at least `band + 100` (the two latest reviews). If he graduates, the new band is `band + 100`, levels rise by one once (step 4.1), and you mention it warmly. If not, the band stays as it was. The band never goes down.
- He then needs two further reviews at `band + 100` above the new band to graduate again, so levels cannot ratchet up from one rating.

Write the row, with the band you just decided:

```sql
insert into coach_reviews (week, summary, focus, hours, classical, rapid, band)
values ('<WEEK>', $s$<SUMMARY>$s$, $f$<FOCUS>$f$, <HOURS>, <CLASSICAL_OR_NULL>, <RAPID_OR_NULL>, <BAND_OR_NULL>)
on conflict (week) do update set summary = excluded.summary, focus = excluded.focus,
  hours = excluded.hours, classical = excluded.classical, rapid = excluded.rapid, band = excluded.band;
```

Ratings come from the latest `coach_ratings` rows for `lichess`, speeds `classical` and `rapid`. If next week's menu is a pre-written baseline one and he graduates, the +1 cannot be applied now: say so warmly and let the weekly feel answers carry on.

**Baseline weeks.** In the baseline weeks (w/c 2026-12-14, 2026-12-21, 2026-12-28) the summary also notes how the baseline is going: games played, tactics and endgame checks done or not, nothing judged yet. **In the review of w/c 2026-12-28 (Sunday 3 January 2027)** write the starting profile into `coach_reviews.summary`: strengths and weaknesses from the six or so annotated games, the tactics check (puzzle rating 1314 versus classical 1528 at the start: is tactics the biggest lever?), the endgame check, and the baseline classical and rapid ratings. Mark it clearly, e.g. start the summary with `Starting profile.`, then a short weekly summary after it.

### 6. Post the review

1. Write the message text: starts `Automated check-in:`, then hours against the 4-hour floor (bonus if over, a plain line if under), what went well, one focus for next week, a line on new game reviews if any (the reviews are in the app), a gentle note if next week is lighter, then a line that any weekend work he tells you about on Monday will be added to this week afterwards, then the two questions, then the link `https://jimmymozzer.github.io/chess-coach/`. Keep it to a short read. Example closing:

> Anything from the weekend you tell me about on Monday, I'll add to this week afterwards. How was your energy for chess this week? Anything you fancy, or want less of, next week?

2. Store the check-in first, with that exact text, and keep the returned `id` and `sent_at`:

```sql
insert into coach_checkins (kind, sent_at, prompt)
values ('review', now(), $p$<MESSAGE_TEXT>$p$) returning id, sent_at;
```

If it fails, retry once; if it still fails, post nothing and stop.

3. Rename the thread, e.g. `Chess weekly review, Sun 20 Dec`, then post the stored text with `mcp__hearthbot__post_message`.
4. Remember the `id` and `sent_at`. The fallback when replying is to match on the prompt text (see "Replying").
5. End the turn. Do not resolve the thread.

## Review reply

Follow "Replying" above for any logged activity. Then handle the two review questions:

- Store the whole reply in `coach_checkins.reply` and put his energy and wishes in `parsed` (`"energy"`, `"wants"`).
- If he asks for more or less of an area and next week's menu is not a pre-written baseline one, adjust it: swap a few tasks of that area for another area's, within the same level rules and total hours. Use `update coach_menu set task_id = ... where ...` on rows you wrote (never delete), and never on baseline weeks.
- If he asks for something outside the menu rules, note it in `parsed.wants` and mention it at the next review.
- Weekend work he reports on the Monday after a review belongs to the week just reviewed (see "Which day and week"). It is filed there automatically.
- Thank him in one line (starting `Automated check-in:`) and resolve the thread.

## If something goes wrong

- A SQL error: read it, fix the statement, retry once. If it still fails, post a short plain message that starts `Automated check-in:` and says the check-in could not be saved this time, and stop. Do not retry in a loop.
- No Stockfish: carry on without it (see game reviews).
- A reply that is unclear: store it raw (`parsed` null), ask nothing further, log nothing, thank him with a line that starts `Automated check-in:`.
