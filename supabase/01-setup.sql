-- Chess coach database setup. Safe to run more than once.
-- Replace <YOUR_CODE> below (keep the quote marks), or set the real code straight afterwards
-- (see README). Use a long passphrase, four or more random words.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.coach_settings (
  id int primary key default 1 check (id = 1),
  code_hash text not null,
  lichess_user text not null,
  chesscom_user text not null
);

create table if not exists public.coach_tasks (
  id text primary key,
  area text not null check (area in ('play','tactics','endgames','strategy','openings')),
  title text not null,
  detail text,
  url text,
  minutes int not null check (minutes between 10 and 90),
  level int not null check (level between 1 and 10),
  active bool not null default true
);

create table if not exists public.coach_menu (
  week date not null,
  task_id text not null references public.coach_tasks (id),
  core bool not null default false,
  position int not null default 0,
  primary key (week, task_id)
);

create table if not exists public.coach_logs (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  week date not null,
  task_id text,
  minutes int not null check (minutes between 1 and 600),
  feel text check (feel in ('easy','right','hard')),
  note text,
  source text not null check (source in ('app','checkin'))
);

create table if not exists public.coach_checkins (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('nudge','review')),
  sent_at timestamptz not null,
  prompt text not null,
  reply text,
  replied_at timestamptz,
  parsed jsonb
);

create table if not exists public.coach_games (
  id text primary key, -- 'lichess:<id>' or 'chesscom:<uuid>'
  site text not null,
  played_at timestamptz not null,
  speed text,
  rated bool,
  colour text,
  result text check (result in ('win','loss','draw')),
  opponent text,
  opp_rating int,
  my_rating int,
  pgn text,
  url text,
  notes text,
  review text
);

create table if not exists public.coach_ratings (
  day date not null,
  site text not null,
  speed text not null,
  rating int not null,
  primary key (day, site, speed)
);

create table if not exists public.coach_reviews (
  week date primary key,
  summary text not null,
  focus text,
  hours numeric,
  classical int,
  rapid int,
  band int -- Lichess classical band floor at this review, e.g. 1500
);
alter table public.coach_reviews add column if not exists band int;

create table if not exists public.coach_import_log (
  at timestamptz not null default now(),
  site text not null,
  ok bool not null,
  detail text
);

alter table public.coach_settings enable row level security;
alter table public.coach_tasks enable row level security;
alter table public.coach_menu enable row level security;
alter table public.coach_logs enable row level security;
alter table public.coach_checkins enable row level security;
alter table public.coach_games enable row level security;
alter table public.coach_ratings enable row level security;
alter table public.coach_reviews enable row level security;
alter table public.coach_import_log enable row level security;

-- Seeds the settings row only if missing, so re-running never resets the code.
insert into public.coach_settings (id, code_hash, lichess_user, chesscom_user)
values (1, extensions.crypt('<YOUR_CODE>', extensions.gen_salt('bf', 10)), 'sleepytubes1', 'sleepytubes')
on conflict (id) do nothing;

create or replace function public.coach_ok(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1 from coach_settings
    where id = 1 and code_hash = crypt(p_code, code_hash)
  );
$$;

-- Only the security definer functions below call this. Keeping it off the API stops anyone using it
-- as a guessing oracle.
revoke execute on function public.coach_ok(text) from public, anon, authenticated;

create or replace function public.coach_state(p_code text, p_week date)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not coach_ok(p_code) then
    raise exception 'wrong code';
  end if;
  return json_build_object(
    'menu', coalesce((
      select json_agg(json_build_object(
        'task_id', m.task_id, 'core', m.core, 'position', m.position,
        'area', t.area, 'title', t.title, 'detail', t.detail, 'url', t.url,
        'minutes', t.minutes, 'level', t.level) order by m.position)
      from coach_menu m join coach_tasks t on t.id = m.task_id
      where m.week = p_week
    ), '[]'::json),
    'logs', coalesce((
      select json_agg(json_build_object(
        'id', id, 'at', at, 'task_id', task_id, 'minutes', minutes,
        'feel', feel, 'note', note, 'source', source) order by at)
      from coach_logs where week = p_week
    ), '[]'::json),
    'prev_weeks', (
      select json_agg(json_build_object(
        'week', w.week,
        'hours', coalesce((select sum(minutes) from coach_logs l where l.week = w.week), 0) / 60.0,
        -- null for a week with no logs, so a quiet week never reads as "hard or missing"
        'hard_or_missing_share', (
          select count(*) filter (where l.feel = 'hard' or l.feel is null)::numeric / nullif(count(*), 0)
          from coach_logs l where l.week = w.week)
      ) order by w.week)
      from (select p_week - 14 as week union all select p_week - 7) w
    )
  );
end
$$;

create or replace function public.coach_log(
  p_code text, p_id uuid, p_week date, p_task text, p_minutes int, p_feel text, p_note text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not coach_ok(p_code) then
    raise exception 'wrong code';
  end if;
  insert into coach_logs (id, week, task_id, minutes, feel, note, source)
  values (p_id, p_week, p_task, p_minutes, p_feel, p_note, 'app')
  on conflict (id) do update set
    week = excluded.week, task_id = excluded.task_id, minutes = excluded.minutes,
    feel = excluded.feel, note = excluded.note;
end
$$;

create or replace function public.coach_unlog(p_code text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not coach_ok(p_code) then
    raise exception 'wrong code';
  end if;
  delete from coach_logs where id = p_id;
end
$$;
