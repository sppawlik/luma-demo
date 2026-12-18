-- Luma demo: session storage. Only the server (secret key, role service_role) can touch it.
create schema if not exists luma;
revoke all on schema luma from public, anon, authenticated;

create table if not exists luma.rooms (
  id text primary key,
  teacher_token text not null,
  student_token text,
  invite text,
  invite_exp timestamptz,
  answers jsonb not null default '[null,null,null,null]',
  checked boolean not null default false,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table luma.rooms enable row level security;
create index if not exists rooms_created_at on luma.rooms (created_at);

create or replace function public.luma_create(p_id text, p_teacher text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from luma.rooms where updated_at < now() - interval '7 days';
  if (select count(*) from luma.rooms where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'luma_limit';
  end if;
  insert into luma.rooms (id, teacher_token) values (p_id, p_teacher);
end $$;

create or replace function public.luma_get(p_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) from luma.rooms r where r.id = p_id
$$;

-- Applies a partial update only if nobody changed the room since p_version was read.
create or replace function public.luma_update(p_id text, p_version integer, p_patch jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  update luma.rooms r set
    answers       = case when p_patch ? 'answers'       then p_patch->'answers'                    else r.answers end,
    checked       = case when p_patch ? 'checked'       then (p_patch->>'checked')::boolean       else r.checked end,
    invite        = case when p_patch ? 'invite'        then p_patch->>'invite'                    else r.invite end,
    invite_exp    = case when p_patch ? 'invite_exp'    then (p_patch->>'invite_exp')::timestamptz else r.invite_exp end,
    student_token = case when p_patch ? 'student_token' then p_patch->>'student_token'             else r.student_token end,
    version = r.version + 1,
    updated_at = now()
  where r.id = p_id and r.version = p_version
  returning to_jsonb(r)
$$;

revoke execute on function public.luma_create(text, text), public.luma_get(text), public.luma_update(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.luma_create(text, text), public.luma_get(text), public.luma_update(text, integer, jsonb) to service_role;

-- Realtime: browsers may only listen to luma:* channels and share presence there.
-- State messages are sent by the server alone, so a student cannot fake them.
drop policy if exists luma_receive on realtime.messages;
create policy luma_receive on realtime.messages for select to anon, authenticated
  using (realtime.topic() like 'luma:%' and extension in ('broadcast', 'presence'));
drop policy if exists luma_presence on realtime.messages;
create policy luma_presence on realtime.messages for insert to anon, authenticated
  with check (realtime.topic() like 'luma:%' and extension = 'presence');
