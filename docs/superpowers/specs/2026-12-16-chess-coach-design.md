# Chess training programme: design

Dec 16, 2026 · @Jimmy Moran

## Why this exists

Jimmy wants his own Dojo-style chess training programme: a level-pitched curriculum, visible progress and graduation through rating bands, plus a coach that checks in with him, so the tracker stays current without him remembering to fill it in.

He reached about 1500 on Lichess by playing very heavily, then burnt out. He is enjoying rapid again and wants structure and targets back. He previously followed the ChessDojo programme and enjoyed all of it except work pitched below his level.

Success in the first month is an honest new baseline and a routine he keeps without strain. Success after that is a rising Lichess classical rating, held at each new band, with training that still feels enjoyable. Rating targets are set only once the baseline exists.

Starting point on 16 December 2026: Lichess classical 1528 (148 games), rapid 985 (57 games), puzzles 1314; Chess.com rapid 570 (best 836, about 2,000 games since April). He has played little in recent weeks.

## Goals, non-goals and anti-goals

**Goals**

- A personal curriculum across five areas, pitched at his real level and stepping up as he improves.
- One tracker app on his phone showing this week’s task menu, hours, ratings, check-in history and progress towards the next band.
- Check-ins that come to him and write his answers into the tracker for him.
- Flexible time: a 4-hour weekly minimum counts as on track; up to 14 to 21 hours is welcome.

**Non-goals**

- Copying ChessDojo’s task lists, text or branding. The content is original, in the same spirit.
- Multi-user features, social features or coaching anyone else.
- Building a chess engine or board; Lichess does the analysis and play.

**Anti-goals** (failure even if it works)

- Recreating the burnout: no streaks, no penalties for a light week, no pressure to play more.
- Nagging: a check-in is skipped when he has already logged that day.
- Boring him with work below his level.
- Any suggestion of suspicion about his play. Reviews are curious and look at his thinking.

## Approaches

Jimmy chose the third approach: his own web app on the same stack as his flat cleaning rota, with Claude running the check-ins.

| Approach | Trade-offs | Outcome |
| --- | --- | --- |
| Tracker page inside the Claude app, with its own data store, plus scheduled Claude check-ins | Quickest to build; lives inside Claude, so less like a phone app | Proposed first, superseded |
| Self-filled tracker plus an iPhone reminder | Cheapest; depends on him remembering to log, which he says fails | Rejected |
| Web app on GitHub Pages with a Supabase database, the same pattern as his flat rota, plus scheduled Claude check-ins that write to the database | Proper home-screen app he already knows; code and data are his; free; more to build | **Chosen** (16 Dec 2026) |

Spreadsheets and Notion-style tools were dropped early because they share the self-filling problem.

## Training content

The programme opens with a three-week baseline, then runs on a weekly task menu drawn from five areas. Claude writes each week’s menu at the Sunday review, pitched from his ratings, his recent games and his check-in answers.

**Baseline (weeks 1 to 3, starting now: w/c 14 December 2026)**

- About six slow games on Lichess at 15+15 or 30+0, each self-annotated before any engine use. Both count as classical on Lichess; 15+10 counts as rapid, because the cut-off is 25 minutes of estimated time (base time plus 40 × increment).
- A tactics check: a timed set of Lichess puzzles plus untimed harder ones, to place his calculation level.
- An endgame check: about ten core positions (king and pawn, rook endings, basic mates) played out against the computer.
- Output: a written starting profile of strengths and weaknesses, and the baseline classical and rapid ratings. The tactics check also tests whether the gap between his puzzle rating (1314) and classical rating (1528) makes tactics his biggest lever; if so, the tactics share rises.

**The five areas** (rough share of time each week)

| Area | Share | What a task looks like |
| --- | --- | --- |
| Play and review | 35% | Play one slow game, write thoughts at key moments, then compare with the engine and Claude’s review |
| Tactics | 25% | Puzzles at or just above his level, plus themed sets built from patterns he missed in his own games |
| Endgames | 15% | One theory topic, then play out its positions against the computer until won or held |
| Strategy | 15% | Study a model game or plan matched to positions he actually reaches |
| Openings | 10% | Build and test a lean repertoire from what he already plays, e.g. the French as Black |

**Task rules**

- Each task takes 20 to 60 minutes and has a clear finish line, a link (a Lichess study, puzzle theme, practice page or game) and an estimated time.
- A week’s menu holds about 4 hours of core tasks plus optional extras up to about 14 hours, so he can choose by mood.
- Each task carries a level. A check-in saying an area felt easy raises the next tasks there; “too hard” lowers them.
- Free resources first: Lichess puzzles, Practice, studies and analysis. Books are suggested only where they clearly help.

**Games and review**

- Lichess is the primary source and scale. Chess.com games are pulled and reviewed too, but its rating is shown separately and never drives targets.
- Claude’s review of each slow game names two or three turning points, the thinking behind them and one thing to practise; it feeds the next menu.

**Bands and graduation**

- Bands are 100 Lichess classical points wide (the starting band is 1500 to 1599).
- He graduates when his classical rating sits at or above the next band’s floor at two Sunday reviews in a row. The menu then steps up a level across all areas.
- Rapid is tracked beside classical and can also show progress when classical games are few.

## The tracker app

The app has four tabs, opens on This week, and is built for a phone first.

1. **This week**: the task menu grouped by area, each with its time, level and link. Tapping a task marks it done and asks how long it took and how it felt (easy, about right, hard). A bar shows hours against the 4-hour floor; time beyond it shows as bonus, never as a target missed. A free-form “I did something else” log covers unplanned study and games.
2. **Progress**: a rating chart over time (Lichess classical and rapid; Chess.com rapid on its own, fainter), the current band and distance to graduation, weekly hours, and how time split across the five areas against the planned shares.
3. **Games**: reviewed games, newest first, each with a Lichess or Chess.com link, his own notes and Claude’s review.
4. **Journal**: every check-in and weekly review as a dated conversation, plus the starting profile and the current focus.

**Behaviour**

- No streaks, no red overdue states. Unfinished tasks simply roll into next week’s menu if still relevant.
- Burnout guard: if logged time runs above 18 hours a week for two weeks, or two weeks of “how did it feel” answers are mostly “hard” or missing, a gentle banner suggests a lighter week and the next menu shrinks.
- The app reads and writes only through database functions that check an access code, entered once per device, as in the flat rota.

## Check-ins and weekly review

Scheduled Claude runs message Jimmy in this Claude project at about 17:15 UK time and write his replies into the database, so the app fills itself.

| When | What happens | Questions (two or three, answerable in two minutes) |
| --- | --- | --- |
| Mon, Wed, Fri 17:15 | Skipped if he has logged anything that day. Otherwise a short nudge | What have you done since last time, roughly how long? How did it feel? Anything too easy or too hard? |
| Sun 17:15 | Weekly review: pulls new games and ratings, reviews new slow games, summarises the week, writes next week’s menu | How was your energy for chess this week? Anything you fancy, or want less of, next week? |

**Rules**

- Each message says plainly that it is an automated check-in.
- One message per check-in and no chasing. An unanswered check-in is recorded as unanswered, never as a failure.
- His free-text reply is parsed into log entries (task, minutes, feel) and stored with the original text, so nothing is lost if parsing is imperfect.
- The Sunday review posts a short summary: hours, what went well, the one focus for next week, and a link to the app.
- In the baseline weeks the Sunday review also tracks baseline progress, and in week 3 it writes the starting profile.

## Data, hosting and privacy

The stack copies the flat rota: a React and TypeScript app bundled into one HTML file on GitHub Pages, with data in Supabase behind an access code.

- **Repository:** a new public GitHub repository under jimmymozzer (public so GitHub Pages stays free). It holds code only; no personal data, codes or keys beyond Supabase’s public browser key.
- **Database:** a new Supabase project in the London region, separate from the flat rota. Tables cover tasks, weekly menus, time logs, check-ins, games and reviews, rating snapshots and settings. Row-level security is on with no policies; the app calls only functions that check the access code, stored as a bcrypt hash.
- **Claude’s access:** the check-in runs read and write through the Supabase connection Claude already has, using the service side, not the app’s code.
- **Game and rating import:** a Supabase scheduled job (an edge function run daily by pg\_cron) fetches recent Lichess and Chess.com games and ratings from their public APIs into the database. This runs on Supabase’s servers, because Claude’s cloud machine cannot reach the Lichess API directly.
- **Keeping it awake:** free Supabase projects pause after about a week unused; the daily import and the check-ins keep it active.
- **Privacy:** the app, repository and database hold chess data only.

## Calls made and what is left to the builder

**Calls Claude made** (Jimmy can overrule any)

- Check-ins at about 17:15 UK time (he said about 5 to 5:30; read as afternoon) on Monday, Wednesday and Friday, with the review on Sunday.
- Lichess classical as the main scale, bands of 100 points, graduation after two Sunday reviews at or above the next floor.
- The five areas and their shares; the baseline length of three weeks.
- A separate Supabase project and a new public repository.
- Game import on Supabase’s servers.

* Delivery: each check-in is a Claude scheduled task on a UK-time schedule, holding the Supabase connection, that posts in a dedicated check-in thread of this project; his reply there is what gets parsed and saved. A dry run of one check-in, posting and then reading a reply, is the first build step, before any app work.
* Game review: the import stores each game’s moves; Claude runs a chess engine (Stockfish) itself to find the turning points, then reads his notes to comment on his thinking.
* His annotations: written in a notes box on each game in the Games tab, or simply in a check-in reply; both are saved against the game.
* Tasks: a curated starter library of tasks with checked links, written by Claude, from which each Sunday menu is picked and adjusted; new tasks are added only with a working link.
* Graduation uses the classical rating recorded at each Sunday review.

**Start and launch:** Jimmy wants to start as soon as possible. Baseline games can be played from today; the import picks up any games played before the app goes live. Target: app live and check-ins on by Sunday 20 December 2026, with the first Sunday review that day. Launch is phased: by 20 December, the database, the check-ins and the This week tab; the Progress, Games and Journal tabs follow by 3 January 2027.

**Left to the builder**

- Exact table design, function names and the app’s visual style (consistent with the flat rota).
- Smoke test with a mocked database, as in the flat rota.
- How the scheduled Claude runs are configured, and the wording of each check-in message within the rules above.
- The first three weeks’ task menus, written before the first check-in.
