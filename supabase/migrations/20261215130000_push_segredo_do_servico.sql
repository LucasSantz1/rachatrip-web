-- A Edge Function "notificar" (service_role) lê o segredo que confere as
-- chamadas do banco (pg_net) e libera a fila e as chaves de envio.
create function public.push_secret()
returns text
language sql stable security definer set search_path = ''
as $$
  select value from private.settings where key = 'push_secret'
$$;
revoke all on function public.push_secret() from public, anon, authenticated;
grant execute on function public.push_secret() to service_role;
