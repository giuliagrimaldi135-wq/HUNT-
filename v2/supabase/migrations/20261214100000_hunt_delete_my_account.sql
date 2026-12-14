-- «Elimina il mio account» in Profilo (requested by the user on 14/12/2026:
-- «cancelliamo il mio account come se dovessi farlo da zero»).
-- Only the signed-in person can delete their own account. Every HUNT table
-- references auth.users with ON DELETE CASCADE, so profile, preferences, CV
-- rows, applications, dossiers, drafts and notifications go with it. The CV
-- files in Storage are removed by the app first, with the person's session.
create or replace function public.hunt_delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.hunt_delete_my_account() from public, anon;
grant execute on function public.hunt_delete_my_account() to authenticated;
