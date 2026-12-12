-- Phone notifications: subscription saved for the caller, moved between accounts,
-- private key readable only by the service role, cron created once.
do $t$
declare u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); n int;
begin
  insert into auth.users(id) values (u1), (u2);
  perform set_config('request.jwt.claim.sub', u1::text, true);
  perform public.hunt_save_push_subscription('https://push.example/abc', 'k1', 'a1', 'test');
  select count(*) into n from public.push_subscriptions where user_id = u1;
  if n <> 1 then raise exception 'subscription not saved'; end if;
  perform set_config('request.jwt.claim.sub', u2::text, true);
  perform public.hunt_save_push_subscription('https://push.example/abc', 'k2', 'a2', 'test');
  select count(*) into n from public.push_subscriptions where user_id = u2 and p256dh = 'k2';
  if n <> 1 then raise exception 'same device not moved to the new account'; end if;
  begin
    perform public.hunt_save_push_subscription('http://insecure', 'k', 'a');
    raise exception 'insecure endpoint accepted';
  exception when raise_exception then
    if sqlerrm <> 'invalid_subscription' then raise; end if;
  end;
  select count(*) into n from cron.job where jobname = 'hunt-push-notify';
  if n <> 1 then raise exception 'cron job missing or duplicated: %', n; end if;
  if has_function_privilege('authenticated', 'public.hunt_vapid_private_key()', 'execute') then raise exception 'private key readable by users'; end if;
  if not has_function_privilege('service_role', 'public.hunt_vapid_private_key()', 'execute') then raise exception 'service role cannot read the key'; end if;
  if has_function_privilege('authenticated', 'public.hunt_store_vapid_keys(text,text)', 'execute') then raise exception 'users can store keys'; end if;
  if not has_function_privilege('authenticated', 'public.hunt_vapid_public_key()', 'execute') then raise exception 'users cannot read the public key'; end if;
end
$t$;
