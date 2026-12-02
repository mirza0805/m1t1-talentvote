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
