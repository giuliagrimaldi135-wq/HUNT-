-- The egress monitor status is readable only by the service role (23/12/2026).
do $$
begin
  if has_function_privilege('anon', 'public.hunt_egress_alert()', 'execute') then
    raise exception 'anon can still execute hunt_egress_alert';
  end if;
  if has_function_privilege('authenticated', 'public.hunt_egress_alert()', 'execute') then
    raise exception 'authenticated can still execute hunt_egress_alert';
  end if;
  if not has_function_privilege('service_role', 'public.hunt_egress_alert()', 'execute') then
    raise exception 'service_role lost execute on hunt_egress_alert';
  end if;
end $$;
