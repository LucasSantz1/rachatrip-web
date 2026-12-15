-- pg_net fica no schema "extensions" (o aviso de segurança do Supabase pede
-- extensões fora do public). As funções continuam em net.http_post.
do $$
begin
  if exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
             where e.extname = 'pg_net' and n.nspname = 'public') then
    execute 'drop extension pg_net';
    execute 'create extension pg_net with schema extensions';
  end if;
end
$$;
