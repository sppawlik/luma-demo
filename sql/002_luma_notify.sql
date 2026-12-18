-- Every successful update notifies listeners on the private channel luma:<id>.
-- The message carries only the new version; clients then fetch their own view via /api/state,
-- so the answer key never travels over Realtime.
create or replace function public.luma_update(p_id text, p_version integer, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  update luma.rooms r set
    answers       = case when p_patch ? 'answers'       then p_patch->'answers'                    else r.answers end,
    checked       = case when p_patch ? 'checked'       then (p_patch->>'checked')::boolean       else r.checked end,
    invite        = case when p_patch ? 'invite'        then p_patch->>'invite'                    else r.invite end,
    invite_exp    = case when p_patch ? 'invite_exp'    then (p_patch->>'invite_exp')::timestamptz else r.invite_exp end,
    student_token = case when p_patch ? 'student_token' then p_patch->>'student_token'             else r.student_token end,
    version = r.version + 1,
    updated_at = now()
  where r.id = p_id and r.version = p_version
  returning to_jsonb(r) into result;
  if result is not null then
    perform realtime.send(jsonb_build_object('version', result->'version'), 'state', 'luma:' || p_id, true);
  end if;
  return result;
end $$;
revoke execute on function public.luma_update(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.luma_update(text, integer, jsonb) to service_role;
