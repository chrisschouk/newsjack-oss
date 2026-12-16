-- CREATE OR REPLACE FUNCTION preserves role-specific grants from the previous
-- function definition. Revoke those inherited grants explicitly so the new
-- atomic functions have the access described by their defining migrations.

revoke all on function public.claim_public_roast(text, integer, integer) from public;
revoke execute on function public.claim_public_roast(text, integer, integer)
  from anon, authenticated;
grant execute on function public.claim_public_roast(text, integer, integer)
  to service_role;

revoke all on function public.replace_user_keywords(text[]) from public;
revoke execute on function public.replace_user_keywords(text[]) from anon;
grant execute on function public.replace_user_keywords(text[]) to authenticated;
