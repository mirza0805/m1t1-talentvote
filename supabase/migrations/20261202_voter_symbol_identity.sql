-- Votify: persist one NOV symbol identity for each registered voter.
-- Apply this migration in the Supabase SQL Editor before deploying the branch.
alter table public.voter_profiles
  add column if not exists symbol_code text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'voter_profiles_symbol_code_check'
      and conrelid = 'public.voter_profiles'::regclass
  ) then
    alter table public.voter_profiles
      add constraint voter_profiles_symbol_code_check
      check (symbol_code is null or symbol_code in (
        'red-triangle',
        'cyan-cube',
        'lime-sphere',
        'purple-star',
        'orange-hexagon'
      ));
  end if;
end $$;

-- Give existing profiles a stable assignment based on their user ID.
update public.voter_profiles
set symbol_code = case mod((('x' || substr(md5(user_id::text), 1, 8))::bit(32)::bigint), 5)
  when 0 then 'red-triangle'
  when 1 then 'cyan-cube'
  when 2 then 'lime-sphere'
  when 3 then 'purple-star'
  else 'orange-hexagon'
end
where symbol_code is null;

-- Public live-draw payload exposes only the non-identifying symbol code.
-- The winner's full name remains the existing public display_label; email/user IDs are not returned.
create or replace function public.get_public_lucky_draw(p_competition_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  result jsonb;
begin
  if not exists (
    select 1 from public.competitions c where c.id = p_competition_id
  ) then
    raise exception 'Competition not found.' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'id', d.id,
    'prize_label', d.prize_label,
    'winner_count', d.winner_count,
    'created_at', d.created_at,
    'competition_name', c.name,
    'winners', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'winner_order', w.winner_order,
          'display_label', coalesce(nullif(trim(vp.full_name), ''), 'Pengundi tanpa nama'),
          'symbol_code', coalesce(vp.symbol_code, 'orange-hexagon')
        ) order by w.winner_order
      )
      from public.lucky_draw_winners w
      left join public.voter_profiles vp on vp.user_id = w.voter_user_id
      where w.draw_id = d.id
    ), '[]'::jsonb)
  )
  into result
  from public.lucky_draws d
  join public.competitions c on c.id = d.competition_id
  where d.competition_id = p_competition_id
  order by d.created_at desc
  limit 1;

  return result;
end;
$function$;
