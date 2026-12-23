-- Backup export (23/12/2026): only hunt_backup_reader can run it, it returns
-- every user table, no one-time Auth tokens, and grants nothing else.
begin;
insert into auth.users(id, email, encrypted_password, recovery_token, confirmation_token)
  values ('00000000-0000-4000-8000-0000000000aa', 'fixture@example.invalid', 'hash', 'secret-recovery', 'secret-confirm');
insert into storage.objects(bucket_id, name, owner_id) values ('cvs', '00000000-0000-4000-8000-0000000000aa/cv.pdf', '00000000-0000-4000-8000-0000000000aa'),
  ('other', 'x.png', null);
create temp table backup_export_out(doc jsonb);
grant insert on backup_export_out to hunt_backup_reader;
set local role hunt_backup_reader;
insert into backup_export_out select hunt_ops.backup_user_export();
reset role;
do $$
declare d jsonb := (select doc from backup_export_out);
begin
  if d->>'format' <> '1' then raise exception 'format'; end if;
  if (select count(*) from jsonb_object_keys(d->'tables')) <> 8 then raise exception 'tables missing'; end if;
  if not (d->'auth_users' @> '[{"email":"fixture@example.invalid"}]') then raise exception 'auth user missing'; end if;
  if (d->'auth_users')::text like '%secret-recovery%' or (d->'auth_users')::text like '%secret-confirm%' then
    raise exception 'one-time tokens exported';
  end if;
  if jsonb_array_length(d->'storage_objects') <> 1 then raise exception 'only cvs objects expected'; end if;
end $$;
-- The backup role cannot read tables directly, and the app roles cannot export.
do $$
begin
  if has_table_privilege('hunt_backup_reader', 'public.profiles', 'select') then raise exception 'backup role reads profiles'; end if;
  if has_table_privilege('hunt_backup_reader', 'auth.users', 'select') then raise exception 'backup role reads auth.users'; end if;
  if has_function_privilege('anon', 'hunt_ops.backup_user_export()', 'execute') then raise exception 'anon can export'; end if;
  if has_function_privilege('authenticated', 'hunt_ops.backup_user_export()', 'execute') then raise exception 'authenticated can export'; end if;
  if has_function_privilege('service_role', 'hunt_ops.backup_user_export()', 'execute') then raise exception 'service_role can export'; end if;
  if (select rolcanlogin from pg_roles where rolname = 'hunt_backup_reader') then raise exception 'role must start without login'; end if;
end $$;
rollback;
select 'OK esportazione backup solo per hunt_backup_reader' as result;
