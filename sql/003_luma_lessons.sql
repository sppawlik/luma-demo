-- Rooms remember which exercise (lesson definition from lib/lessons/*.json) they run.
alter table luma.rooms add column if not exists lesson text not null default 'water-cycle';

drop function if exists public.luma_create(text, text);
create or replace function public.luma_create(p_id text, p_teacher text, p_lesson text default 'water-cycle', p_size integer default 4) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from luma.rooms where updated_at < now() - interval '7 days';
  if (select count(*) from luma.rooms where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'luma_limit';
  end if;
  if p_size not between 1 and 30 then raise exception 'bad size'; end if;
  insert into luma.rooms (id, teacher_token, lesson, answers)
  values (p_id, p_teacher, p_lesson, (select jsonb_agg(null::int) from generate_series(1, p_size)));
end $$;
revoke execute on function public.luma_create(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.luma_create(text, text, text, integer) to service_role;
