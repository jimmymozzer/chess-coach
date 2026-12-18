-- Fixes from the phase 1 final review. Safe to run more than once. Not yet applied.
-- Run in the Supabase SQL editor (project chess-coach, kovitqcdtbxyfvdqmsnu).
-- It changes no data and does not touch the access code.

-- I4: the Lichess classical band floor is stored with each review.
alter table public.coach_reviews add column if not exists band int;

-- I1: a week with no logs has a null hard_or_missing_share (it used to be 1).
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

-- I6: the browser never calls coach_ok directly. The security definer functions above do.
revoke execute on function public.coach_ok(text) from public, anon, authenticated;
