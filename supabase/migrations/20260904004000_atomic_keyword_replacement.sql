-- Replace a user's complete keyword set inside one database transaction. The
-- former delete-then-insert sequence could erase every keyword if the insert
-- failed after the delete committed.

create or replace function public.replace_user_keywords(p_keywords text[])
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'authentication required';
  end if;

  if coalesce(array_length(p_keywords, 1), 0) > 25 then
    raise exception 'too many keywords';
  end if;

  delete from public.user_keywords where user_id = v_user_id;

  insert into public.user_keywords (user_id, keyword)
  select v_user_id, requested.keyword
  from unnest(coalesce(p_keywords, array[]::text[])) as requested(keyword);
end;
$$;

revoke all on function public.replace_user_keywords(text[]) from public;
grant execute on function public.replace_user_keywords(text[]) to authenticated;
