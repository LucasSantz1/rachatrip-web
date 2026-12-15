-- Segurança, contas e painel do dono do sistema.
--
-- 1. Dados pessoais criptografados campo a campo (chave Pix e telefone),
--    com AES-256 (pgcrypto) e a chave guardada no Vault do Supabase.
-- 2. Dono do sistema (platform_admins): só entra com o segundo fator (aal2),
--    e cada consulta a dados de usuários fica no registro de acessos.
-- 3. Limite de tentativas (rate limit) nos links e na leitura de cupom.
-- 4. Exclusão de conta: as referências ao autor viram nulas, sem travar.
-- 5. Notificações push: inscrições por aparelho e fila de avisos.
--
-- As senhas não passam por aqui: o Supabase Auth guarda só o hash (bcrypt).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Criptografia dos dados pessoais
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'rachatrip_data_key') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'rachatrip_data_key',
      'Chave dos dados pessoais do RachaTrip (chave Pix e telefone)'
    );
  end if;
end
$$;

create function private.data_key()
returns text
language sql stable security definer set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'rachatrip_data_key' limit 1
$$;

create function private.encrypt_text(p_value text)
returns bytea
language sql volatile security definer set search_path = ''
as $$
  select case
    when p_value is null or btrim(p_value) = '' then null
    else extensions.pgp_sym_encrypt(btrim(p_value), private.data_key(), 'cipher-algo=aes256, compress-algo=0')
  end
$$;

create function private.decrypt_text(p_value bytea)
returns text
language sql stable security definer set search_path = ''
as $$
  select case when p_value is null then null else extensions.pgp_sym_decrypt(p_value, private.data_key()) end
$$;

alter table public.participants
  add column pix_key_enc bytea,
  add column phone text check (char_length(phone) <= 20),
  add column phone_enc bytea;

comment on column public.participants.pix_key is
  'Só de passagem: o app manda a chave aqui, o gatilho criptografa em pix_key_enc e apaga. Vazio = remover a chave.';
comment on column public.participants.phone is
  'Só de passagem, como pix_key. Fica criptografado em phone_enc.';

-- Chaves Pix já salvas em texto: criptografa agora (sem entrar no histórico).
alter table public.participants disable trigger participants_log;
update public.participants
set pix_key_enc = private.encrypt_text(pix_key), pix_key = null
where pix_key is not null;
alter table public.participants enable trigger participants_log;

-- Criptografa o que chegou em pix_key/phone e nunca deixa o texto salvo.
-- Nulo = não mexer (atualizações que não tratam desses campos); '' = apagar.
create function private.encrypt_participant()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.pix_key_enc := private.encrypt_text(new.pix_key);
    new.phone_enc := private.encrypt_text(new.phone);
  else
    if new.pix_key is null then
      new.pix_key_enc := old.pix_key_enc;
    elsif btrim(new.pix_key) is distinct from private.decrypt_text(old.pix_key_enc) then
      new.pix_key_enc := private.encrypt_text(new.pix_key);
    else
      new.pix_key_enc := old.pix_key_enc;
    end if;
    if new.phone is null then
      new.phone_enc := old.phone_enc;
    elsif btrim(new.phone) is distinct from private.decrypt_text(old.phone_enc) then
      new.phone_enc := private.encrypt_text(new.phone);
    else
      new.phone_enc := old.phone_enc;
    end if;
  end if;
  new.pix_key := null;
  new.phone := null;
  return new;
end
$$;
-- "zz": roda depois dos outros gatilhos before (ordem alfabética).
create trigger participants_zz_encrypt before insert or update on public.participants
  for each row execute function private.encrypt_participant();


-- ---------------------------------------------------------------------------
-- 2. Dono do sistema, segundo fator e registro de acessos
-- ---------------------------------------------------------------------------

create table private.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table private.platform_admins enable row level security;
revoke all on table private.platform_admins from public, anon, authenticated;

create table private.admin_audit (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index admin_audit_created_at_idx on private.admin_audit (created_at desc);
alter table private.admin_audit enable row level security;
revoke all on table private.admin_audit from public, anon, authenticated;

-- Só vale com o segundo fator confirmado nesta sessão (aal2).
create function private.is_platform_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (select 1 from private.platform_admins where user_id = (select auth.uid()))
$$;

create function private.require_platform_admin()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Acesso restrito ao painel do dono do sistema (com o segundo fator).' using errcode = '42501';
  end if;
end
$$;

-- Mostra o dado só para quem participa da viagem (ou o dono do sistema).
create function private.reveal(p_trip uuid, p_value bytea)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p_value is null then null
    when private.is_trip_member(p_trip) or private.is_platform_admin() then private.decrypt_text(p_value)
  end
$$;

create function private.audit(p_action text, p_target_type text default null, p_target_id text default null, p_details jsonb default '{}')
returns void
language sql volatile security definer set search_path = ''
as $$
  insert into private.admin_audit (admin_id, action, target_type, target_id, details)
  values ((select auth.uid()), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'))
$$;

-- ---------------------------------------------------------------------------
-- 3. Limite de tentativas
-- ---------------------------------------------------------------------------

create table private.rate_limits (
  bucket text not null,
  subject text not null,
  window_start timestamptz not null,
  hits integer not null,
  primary key (bucket, subject)
);
alter table private.rate_limits enable row level security;
revoke all on table private.rate_limits from public, anon, authenticated;

-- Conta uma tentativa. Passou do limite na janela: recusa até a janela virar.
create function private.hit_rate_limit(p_bucket text, p_max integer, p_window interval)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_hits integer;
begin
  insert into private.rate_limits as r (bucket, subject, window_start, hits)
  values (p_bucket, coalesce((select auth.uid())::text, 'anon'), now(), 1)
  on conflict (bucket, subject) do update set
    hits = case when r.window_start < now() - p_window then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - p_window then now() else r.window_start end
  returning hits into v_hits;
  if v_hits > p_max then
    raise exception 'Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.' using errcode = 'P0429';
  end if;
end
$$;

-- Entra numa viagem com um link. Link errado não gera erro (devolve vazio),
-- para a tentativa continuar contada: 30 tentativas a cada 10 minutos.
create or replace function public.claim_link(p_code text)
returns table (trip_id uuid, role public.trip_role, participant_id uuid)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_parts text[] := string_to_array(btrim(coalesce(p_code, '')), '.');
  v_id uuid;
  v_trip uuid;
  v_version integer;
  v_current public.trip_role;
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Entre antes de usar o link.' using errcode = '42501';
  end if;
  perform private.hit_rate_limit('claim_link', 30, interval '10 minutes');
  if cardinality(v_parts) <> 3 or v_parts[1] not in ('p', 'a') then
    return;
  end if;
  v_id := private.try_uuid(v_parts[2]);
  if v_id is null then
    return;
  end if;

  if v_parts[1] = 'p' then
    select p.trip_id, p.link_version into v_trip, v_version
    from public.participants p
    where p.id = v_id and p.deleted_at is null and p.kind = 'person';
    if v_trip is null or v_parts[3] <> private.link_signature('p', v_id, v_version) then
      return;
    end if;
    select m.role into v_current from public.trip_members m where m.trip_id = v_trip and m.user_id = v_user;
    if v_current is null then
      insert into public.trip_members (trip_id, user_id, role, participant_id)
      values (v_trip, v_user, 'participant', v_id);
    else
      update public.trip_members m set participant_id = v_id, updated_at = now()
      where m.trip_id = v_trip and m.user_id = v_user;
    end if;
  else
    select t.admin_invite_version into v_version from public.trips t where t.id = v_id and t.deleted_at is null;
    if v_version is null or v_parts[3] <> private.link_signature('a', v_id, v_version) then
      return;
    end if;
    if private.is_anonymous() then
      raise exception 'Entre com seu e-mail para aceitar o convite de administrador.' using errcode = '42501';
    end if;
    v_trip := v_id;
    insert into public.trip_members (trip_id, user_id, role)
    values (v_trip, v_user, 'admin')
    on conflict on constraint trip_members_pkey do update
      set role = case when public.trip_members.role = 'owner' then 'owner'::public.trip_role else 'admin'::public.trip_role end,
          updated_at = now();
  end if;

  return query
  select m.trip_id, m.role, m.participant_id
  from public.trip_members m
  where m.trip_id = v_trip and m.user_id = v_user;
end
$$;

-- Leitura de cupom com IA (paga por uso): 20 por pessoa por dia.
create function public.consume_ai_quota()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.trip_members where user_id = (select auth.uid())) then
    raise exception 'Entre numa viagem para usar a leitura de cupons.' using errcode = '42501';
  end if;
  perform private.hit_rate_limit('ai_receipt', 20, interval '1 day');
end
$$;

-- ---------------------------------------------------------------------------
-- 4. Exclusão de conta: o autor vira nulo em vez de travar a exclusão
-- ---------------------------------------------------------------------------

alter table public.trips alter column created_by drop not null;
alter table public.trips drop constraint trips_created_by_fkey,
  add constraint trips_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.expenses alter column created_by drop not null;
alter table public.expenses drop constraint expenses_created_by_fkey,
  add constraint expenses_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.payments alter column created_by drop not null;
alter table public.payments drop constraint payments_created_by_fkey,
  add constraint payments_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.payments drop constraint payments_confirmed_by_fkey,
  add constraint payments_confirmed_by_fkey foreign key (confirmed_by) references auth.users (id) on delete set null;
alter table public.attachments alter column created_by drop not null;
alter table public.attachments drop constraint attachments_created_by_fkey,
  add constraint attachments_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Sincronização: devolve chave Pix e telefone abertos só para quem pode ver
-- ---------------------------------------------------------------------------

create or replace function public.pull_changes(p_since timestamptz default null)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select m.trip_id, m.role, m.participant_id
    from public.trip_members m
    where m.user_id = (select auth.uid())
  )
  select jsonb_build_object(
    'server_time', now(),
    'memberships', coalesce((select jsonb_agg(to_jsonb(mine)) from mine), '[]'::jsonb),
    'trips', coalesce((select jsonb_agg(to_jsonb(t) - 'admin_invite_version') from public.trips t
      where t.id in (select trip_id from mine) and (p_since is null or t.updated_at > p_since)), '[]'::jsonb),
    'participants', coalesce((select jsonb_agg(
        (to_jsonb(p) - 'link_version' - 'pix_key_enc' - 'phone_enc')
        || jsonb_build_object('pix_key', private.reveal(p.trip_id, p.pix_key_enc), 'phone', private.reveal(p.trip_id, p.phone_enc)))
      from public.participants p
      where p.trip_id in (select trip_id from mine) and (p_since is null or p.updated_at > p_since)), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(to_jsonb(e)) from public.expenses e
      where e.trip_id in (select trip_id from mine) and (p_since is null or e.updated_at > p_since)), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(to_jsonb(p)) from public.payments p
      where p.trip_id in (select trip_id from mine) and (p_since is null or p.updated_at > p_since)), '[]'::jsonb),
    'attachments', coalesce((select jsonb_agg(to_jsonb(a)) from public.attachments a
      where a.trip_id in (select trip_id from mine) and (p_since is null or a.updated_at > p_since)), '[]'::jsonb)
  )
$$;

-- ---------------------------------------------------------------------------
-- Painel do dono do sistema (RPC). Todas exigem aal2 e ficam registradas.
-- ---------------------------------------------------------------------------

-- O que o app precisa saber para abrir o painel (sem revelar nada a terceiros).
create function public.admin_whoami()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'is_admin', exists (select 1 from private.platform_admins where user_id = (select auth.uid())),
    'aal', coalesce((select auth.jwt() ->> 'aal'), 'aal1')
  )
$$;

create function public.admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  return jsonb_build_object(
    'users', (select count(*) from auth.users where not coalesce(is_anonymous, false)),
    'anonymous_users', (select count(*) from auth.users where coalesce(is_anonymous, false)),
    'banned_users', (select count(*) from auth.users where banned_until > now()),
    'new_users_7d', (select count(*) from auth.users where not coalesce(is_anonymous, false) and created_at > now() - interval '7 days'),
    'active_users_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'trips', (select count(*) from public.trips where deleted_at is null),
    'trips_active_30d', (select count(*) from public.trips t where t.deleted_at is null and t.updated_at > now() - interval '30 days'),
    'participants', (select count(*) from public.participants where deleted_at is null and kind = 'person'),
    'expenses', (select count(*) from public.expenses where deleted_at is null),
    'expenses_cents', (select coalesce(sum(cents), 0) from public.expenses where deleted_at is null),
    'payments', (select count(*) from public.payments where deleted_at is null),
    'payments_pending', (select count(*) from public.payments where deleted_at is null and status = 'pending'),
    'attachments', (select count(*) from public.attachments where deleted_at is null),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'users', (select count(*) from auth.users u where not coalesce(u.is_anonymous, false) and u.created_at::date = d::date),
        'expenses', (select count(*) from public.expenses e where e.created_at::date = d::date)
      ) order by d)
      from generate_series(current_date - 29, current_date, interval '1 day') as d
    )
  );
end
$$;

create function public.admin_list_users(p_search text default null, p_include_anonymous boolean default false,
                                        p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, email text, is_anonymous boolean, provider text, created_at timestamptz,
               last_sign_in_at timestamptz, banned_until timestamptz, owned_trips bigint, member_trips bigint,
               is_platform_admin boolean, total_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_platform_admin();
  return query
  with filtered as (
    select u.* from auth.users u
    where (p_include_anonymous or not coalesce(u.is_anonymous, false))
      and (p_search is null or btrim(p_search) = '' or u.email ilike '%' || btrim(p_search) || '%' or u.id::text = btrim(p_search))
  )
  select f.id, f.email::text, coalesce(f.is_anonymous, false), coalesce(f.raw_app_meta_data ->> 'provider', 'email'),
         f.created_at, f.last_sign_in_at, f.banned_until,
         (select count(*) from public.trip_members m where m.user_id = f.id and m.role = 'owner'),
         (select count(*) from public.trip_members m where m.user_id = f.id),
         exists (select 1 from private.platform_admins a where a.user_id = f.id),
         count(*) over ()
  from filtered f
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end
$$;

create function public.admin_list_trips(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, name text, destination text, owner_email text, members bigint, participants bigint,
               expenses bigint, total_cents bigint, created_at timestamptz, updated_at timestamptz,
               deleted_at timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_platform_admin();
  return query
  with filtered as (
    select t.* from public.trips t
    where p_search is null or btrim(p_search) = '' or t.name ilike '%' || btrim(p_search) || '%'
       or t.destination ilike '%' || btrim(p_search) || '%' or t.id::text = btrim(p_search)
  )
  select f.id, f.name, f.destination,
         (select u.email::text from public.trip_members m join auth.users u on u.id = m.user_id
          where m.trip_id = f.id and m.role = 'owner' limit 1),
         (select count(*) from public.trip_members m where m.trip_id = f.id),
         (select count(*) from public.participants p where p.trip_id = f.id and p.deleted_at is null),
         (select count(*) from public.expenses e where e.trip_id = f.id and e.deleted_at is null),
         (select coalesce(sum(e.cents), 0)::bigint from public.expenses e where e.trip_id = f.id and e.deleted_at is null),
         f.created_at, f.updated_at, f.deleted_at,
         count(*) over ()
  from filtered f
  order by f.updated_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end
$$;

-- Viagem inteira, só leitura, para suporte. Registra o acesso.
create function public.admin_trip(p_trip uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_platform_admin();
  if not exists (select 1 from public.trips where id = p_trip) then
    raise exception 'Viagem não encontrada.' using errcode = '22023';
  end if;
  perform private.audit('trip.view', 'trip', p_trip::text);
  select jsonb_build_object(
    'trip', (select to_jsonb(t) - 'admin_invite_version' from public.trips t where t.id = p_trip),
    'participants', coalesce((select jsonb_agg(
        (to_jsonb(p) - 'link_version' - 'pix_key_enc' - 'phone_enc')
        || jsonb_build_object('pix_key', private.decrypt_text(p.pix_key_enc), 'phone', private.decrypt_text(p.phone_enc))
        order by p.sort_key)
      from public.participants p where p.trip_id = p_trip), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(to_jsonb(e) order by e.date desc) from public.expenses e where e.trip_id = p_trip), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(to_jsonb(p) order by p.date desc) from public.payments p where p.trip_id = p_trip), '[]'::jsonb),
    'attachments', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from public.attachments a where a.trip_id = p_trip), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'role', m.role, 'participant_id', m.participant_id,
        'email', u.email, 'is_anonymous', coalesce(u.is_anonymous, false), 'joined_at', m.created_at)
        order by m.role, m.created_at)
      from public.trip_members m join auth.users u on u.id = m.user_id where m.trip_id = p_trip), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc)
      from (select * from public.activity where trip_id = p_trip order by created_at desc limit 100) a), '[]'::jsonb)
  ) into v_result;
  return v_result;
end
$$;

create function public.admin_user(p_user uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_platform_admin();
  perform private.audit('user.view', 'user', p_user::text);
  select jsonb_build_object(
    'user', jsonb_build_object(
      'id', u.id, 'email', u.email, 'is_anonymous', coalesce(u.is_anonymous, false),
      'provider', coalesce(u.raw_app_meta_data ->> 'provider', 'email'),
      'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
      'email_confirmed_at', u.email_confirmed_at, 'banned_until', u.banned_until),
    'trips', coalesce((select jsonb_agg(jsonb_build_object(
        'trip_id', m.trip_id, 'name', t.name, 'role', m.role, 'participant_id', m.participant_id,
        'deleted_at', t.deleted_at) order by t.updated_at desc)
      from public.trip_members m join public.trips t on t.id = m.trip_id where m.user_id = u.id), '[]'::jsonb)
  ) into v_result
  from auth.users u where u.id = p_user;
  if v_result is null then
    raise exception 'Conta não encontrada.' using errcode = '22023';
  end if;
  return v_result;
end
$$;

create function public.admin_audit_log(p_limit integer default 100)
returns table (id bigint, admin_email text, action text, target_type text, target_id text, details jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_platform_admin();
  return query
  select a.id, u.email::text, a.action, a.target_type, a.target_id, a.details, a.created_at
  from private.admin_audit a left join auth.users u on u.id = a.admin_id
  order by a.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
end
$$;

-- Link pessoal de um participante para o suporte (opcionalmente gerando um novo).
create function public.admin_participant_link(p_participant uuid, p_rotate boolean default false)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_trip uuid;
  v_version integer;
begin
  perform private.require_platform_admin();
  select trip_id into v_trip from public.participants
  where id = p_participant and deleted_at is null and kind = 'person';
  if v_trip is null then
    raise exception 'Participante não encontrado.' using errcode = '22023';
  end if;
  if p_rotate then
    update public.participants set link_version = link_version + 1, edited_at = now() where id = p_participant;
    delete from public.trip_members where trip_id = v_trip and participant_id = p_participant and role = 'participant';
  end if;
  select link_version into v_version from public.participants where id = p_participant;
  perform private.audit(case when p_rotate then 'participant.link_rotated' else 'participant.link_viewed' end,
                        'participant', p_participant::text, jsonb_build_object('trip_id', v_trip));
  return 'p.' || p_participant::text || '.' || private.link_signature('p', p_participant, v_version);
end
$$;

-- Ações feitas pela Edge Function de suporte (com o token do dono) ficam registradas aqui.
create function public.admin_record(p_action text, p_target_type text default null, p_target_id text default null,
                                    p_details jsonb default '{}')
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_platform_admin();
  if p_action !~ '^[a-z_]+\.[a-z_]+$' then
    raise exception 'Ação inválida.' using errcode = '22023';
  end if;
  perform private.audit(p_action, p_target_type, p_target_id, p_details);
end
$$;

-- Antes de excluir uma conta: viagens em que ela é a única administradora são
-- apagadas (com tudo dentro); nas outras, o administrador mais antigo vira dono.
-- Devolve os ids das viagens apagadas, para a Edge Function limpar os arquivos.
create function public.admin_prepare_user_deletion(p_user uuid)
returns uuid[]
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_trip uuid;
  v_heir uuid;
  v_deleted uuid[] := '{}';
begin
  perform private.require_platform_admin();
  if exists (select 1 from private.platform_admins where user_id = p_user) then
    raise exception 'A conta do dono do sistema não pode ser excluída pelo painel.' using errcode = '42501';
  end if;
  for v_trip in select trip_id from public.trip_members where user_id = p_user and role = 'owner' loop
    select user_id into v_heir from public.trip_members
    where trip_id = v_trip and user_id <> p_user and role = 'admin'
    order by created_at limit 1;
    if v_heir is null then
      delete from public.trips where id = v_trip;
      v_deleted := v_deleted || v_trip;
    else
      update public.trip_members set role = 'owner', updated_at = now() where trip_id = v_trip and user_id = v_heir;
    end if;
  end loop;
  delete from public.trip_members where user_id = p_user;
  perform private.audit('user.delete_prepared', 'user', p_user::text, jsonb_build_object('deleted_trips', to_jsonb(v_deleted)));
  return v_deleted;
end
$$;

-- Comprovante para o suporte: confere e registra; a URL assinada sai da Edge Function.
create function public.admin_attachment(p_attachment uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_row public.attachments%rowtype;
begin
  perform private.require_platform_admin();
  select * into v_row from public.attachments where id = p_attachment;
  if v_row.id is null then
    raise exception 'Comprovante não encontrado.' using errcode = '22023';
  end if;
  perform private.audit('attachment.view', 'attachment', p_attachment::text, jsonb_build_object('trip_id', v_row.trip_id));
  return jsonb_build_object('storage_path', v_row.storage_path, 'mime_type', v_row.mime_type, 'trip_id', v_row.trip_id);
end
$$;

-- ---------------------------------------------------------------------------
-- 5. Notificações push
-- ---------------------------------------------------------------------------

create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000 and endpoint like 'https://%'),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  prefs jsonb not null default '{"payments": true, "expenses": true}',
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "Cada um vê as próprias inscrições" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Cada um apaga as próprias inscrições" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_subscriptions from anon;
revoke insert, update, truncate on public.push_subscriptions from authenticated;

-- O endereço de push é do navegador: quem estiver nele agora fica com ele.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text,
                                              p_prefs jsonb default null, p_user_agent text default null)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Entre para receber avisos.' using errcode = '42501';
  end if;
  perform private.hit_rate_limit('push_subscribe', 30, interval '1 hour');
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, prefs, user_agent)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth,
          coalesce(p_prefs, '{"payments": true, "expenses": true}'), left(p_user_agent, 300))
  on conflict (endpoint) do update set
    user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    prefs = coalesce(p_prefs, public.push_subscriptions.prefs), user_agent = excluded.user_agent;
end
$$;

-- Avisos a enviar. A Edge Function "notificar" lê, manda e marca como enviado.
create table private.push_queue (
  id bigint generated always as identity primary key,
  user_ids uuid[] not null,
  kind text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table private.push_queue enable row level security;
revoke all on table private.push_queue from public, anon, authenticated;

insert into private.settings (key, value)
values ('push_secret', encode(extensions.gen_random_bytes(32), 'hex')),
       ('functions_url', 'https://tiidfoslnbrjfpjpptfn.supabase.co/functions/v1')
on conflict (key) do nothing;

-- Usuários ligados a participantes da viagem (menos quem fez a ação).
create function private.users_of_participants(p_trip uuid, p_participants uuid[])
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct m.user_id), '{}')
  from public.trip_members m
  where m.trip_id = p_trip and m.participant_id = any (p_participants)
    and m.user_id is distinct from (select auth.uid())
$$;

-- Enfileira o aviso e chama a Edge Function (pg_net), se existir.
create function private.queue_push(p_user_ids uuid[], p_kind text, p_payload jsonb)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_url text := (select value from private.settings where key = 'functions_url');
  v_secret text := (select value from private.settings where key = 'push_secret');
begin
  if p_user_ids is null or cardinality(p_user_ids) = 0 then
    return;
  end if;
  if not exists (select 1 from public.push_subscriptions where user_id = any (p_user_ids)) then
    return;
  end if;
  insert into private.push_queue (user_ids, kind, payload) values (p_user_ids, p_kind, p_payload);
  if v_url is not null and to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is not null then
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
      using v_url || '/notificar', jsonb_build_object('action', 'flush'),
            jsonb_build_object('Content-Type', 'application/json', 'x-rachatrip-secret', v_secret);
  end if;
exception when others then
  -- Aviso nunca derruba o registro da despesa ou do pagamento.
  raise warning 'push: %', sqlerrm;
end
$$;

create function private.notify_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_trip text := (select name from public.trips where id = new.trip_id);
  v_actor text := (select p.name from public.trip_members m join public.participants p on p.id = m.participant_id
                   where m.trip_id = new.trip_id and m.user_id = (select auth.uid()));
begin
  if tg_table_name = 'expenses' then
    if tg_op = 'INSERT' and new.deleted_at is null then
      perform private.queue_push(
        private.users_of_participants(new.trip_id, new.participant_ids), 'expense',
        jsonb_build_object('trip_id', new.trip_id, 'trip', v_trip, 'actor', v_actor,
                           'description', new.description, 'cents', new.cents));
    end if;
  elsif tg_table_name = 'payments' and new.deleted_at is null then
    if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
      perform private.queue_push(
        private.users_of_participants(new.trip_id, array[new.to_id]), 'payment_pending',
        jsonb_build_object('trip_id', new.trip_id, 'trip', v_trip, 'actor', v_actor, 'cents', new.cents,
                           'from', (select name from public.participants where id = new.from_id)));
    elsif new.status = 'confirmed' and (tg_op = 'INSERT' or old.status <> 'confirmed') then
      perform private.queue_push(
        private.users_of_participants(new.trip_id, array[new.from_id]), 'payment_confirmed',
        jsonb_build_object('trip_id', new.trip_id, 'trip', v_trip, 'cents', new.cents,
                           'to', (select name from public.participants where id = new.to_id)));
    end if;
  end if;
  return null;
end
$$;
create trigger expenses_notify after insert on public.expenses
  for each row execute function private.notify_change();
create trigger payments_notify after insert or update of status on public.payments
  for each row execute function private.notify_change();

-- Só a Edge Function (service_role) lê a fila e as chaves de envio.
create function public.push_take(p_secret text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_items jsonb;
begin
  if p_secret is distinct from (select value from private.settings where key = 'push_secret') then
    raise exception 'Não autorizado.' using errcode = '42501';
  end if;
  with taken as (
    update private.push_queue set sent_at = now()
    where id in (select id from private.push_queue where sent_at is null order by id limit 50 for update skip locked)
    returning *
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'kind', t.kind, 'payload', t.payload,
      'subscriptions', coalesce((select jsonb_agg(jsonb_build_object(
          'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs))
        from public.push_subscriptions s where s.user_id = any (t.user_ids)), '[]'::jsonb))), '[]'::jsonb)
  into v_items from taken t;
  return v_items;
end
$$;

-- Chaves VAPID: a pública é do app; a privada fica no Vault.
create function public.push_public_key()
returns text
language sql stable security definer set search_path = ''
as $$
  select value from private.settings where key = 'vapid_public_key'
$$;

create function public.push_keys(p_secret text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_secret is distinct from (select value from private.settings where key = 'push_secret') then
    raise exception 'Não autorizado.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'public', (select value from private.settings where key = 'vapid_public_key'),
    'private', (select decrypted_secret from vault.decrypted_secrets where name = 'rachatrip_vapid_private' limit 1));
end
$$;

create function public.push_set_keys(p_secret text, p_public text, p_private text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_secret is distinct from (select value from private.settings where key = 'push_secret') then
    raise exception 'Não autorizado.' using errcode = '42501';
  end if;
  if exists (select 1 from private.settings where key = 'vapid_public_key') then
    return;
  end if;
  insert into private.settings (key, value) values ('vapid_public_key', p_public);
  perform vault.create_secret(p_private, 'rachatrip_vapid_private', 'Chave privada VAPID das notificações');
end
$$;

-- Assinaturas que o serviço de push recusou (aparelho desinstalou o app).
create function public.push_forget(p_secret text, p_endpoints text[])
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_secret is distinct from (select value from private.settings where key = 'push_secret') then
    raise exception 'Não autorizado.' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
end
$$;

-- ---------------------------------------------------------------------------
-- Limpeza: contas anônimas sem viagem há mais de 30 dias
-- ---------------------------------------------------------------------------

create function private.cleanup_anonymous_users()
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from auth.users u
  where coalesce(u.is_anonymous, false)
    and u.created_at < now() - interval '30 days'
    and not exists (select 1 from public.trip_members m where m.user_id = u.id);
  get diagnostics v_count = row_count;
  delete from private.rate_limits where window_start < now() - interval '2 days';
  delete from private.push_queue where sent_at < now() - interval '7 days';
  return v_count;
end
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    execute $cron$select cron.schedule('rachatrip-limpeza', '17 4 * * *', 'select private.cleanup_anonymous_users()')$cron$;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    execute 'create extension if not exists pg_net with schema extensions';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Permissões das funções novas
-- ---------------------------------------------------------------------------

revoke all on function private.data_key() from public, anon, authenticated;
revoke all on function private.encrypt_text(text) from public, anon, authenticated;
revoke all on function private.decrypt_text(bytea) from public, anon, authenticated;
revoke all on function private.reveal(uuid, bytea) from public, anon;
revoke all on function private.encrypt_participant() from public, anon, authenticated;
revoke all on function private.is_platform_admin() from public, anon;
revoke all on function private.require_platform_admin() from public, anon, authenticated;
revoke all on function private.audit(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function private.hit_rate_limit(text, integer, interval) from public, anon, authenticated;
revoke all on function private.users_of_participants(uuid, uuid[]) from public, anon, authenticated;
revoke all on function private.queue_push(uuid[], text, jsonb) from public, anon, authenticated;
revoke all on function private.notify_change() from public, anon, authenticated;
revoke all on function private.cleanup_anonymous_users() from public, anon, authenticated;
-- Funções de gatilho criadas antes também saem do alcance de quem não entrou.
revoke all on all functions in schema private from public, anon;
-- pull_changes roda com as permissões de quem chama e precisa destas duas.
grant execute on function private.reveal(uuid, bytea) to authenticated;
grant execute on function private.is_platform_admin() to authenticated;

revoke all on function public.claim_link(text) from public, anon;
revoke all on function public.consume_ai_quota() from public, anon;
revoke all on function public.pull_changes(timestamptz) from public, anon;
revoke all on function public.admin_whoami() from public, anon;
revoke all on function public.admin_overview() from public, anon;
revoke all on function public.admin_list_users(text, boolean, integer, integer) from public, anon;
revoke all on function public.admin_list_trips(text, integer, integer) from public, anon;
revoke all on function public.admin_trip(uuid) from public, anon;
revoke all on function public.admin_user(uuid) from public, anon;
revoke all on function public.admin_audit_log(integer) from public, anon;
revoke all on function public.admin_participant_link(uuid, boolean) from public, anon;
revoke all on function public.admin_record(text, text, text, jsonb) from public, anon;
revoke all on function public.admin_prepare_user_deletion(uuid) from public, anon;
revoke all on function public.admin_attachment(uuid) from public, anon;
revoke all on function public.save_push_subscription(text, text, text, jsonb, text) from public, anon;
revoke all on function public.push_public_key() from public, anon;
revoke all on function public.push_take(text) from public, anon, authenticated;
revoke all on function public.push_keys(text) from public, anon, authenticated;
revoke all on function public.push_set_keys(text, text, text) from public, anon, authenticated;
revoke all on function public.push_forget(text, text[]) from public, anon, authenticated;

grant execute on function public.claim_link(text) to authenticated;
grant execute on function public.consume_ai_quota() to authenticated;
grant execute on function public.pull_changes(timestamptz) to authenticated;
grant execute on function public.admin_whoami() to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_list_users(text, boolean, integer, integer) to authenticated;
grant execute on function public.admin_list_trips(text, integer, integer) to authenticated;
grant execute on function public.admin_trip(uuid) to authenticated;
grant execute on function public.admin_user(uuid) to authenticated;
grant execute on function public.admin_audit_log(integer) to authenticated;
grant execute on function public.admin_participant_link(uuid, boolean) to authenticated;
grant execute on function public.admin_record(text, text, text, jsonb) to authenticated;
grant execute on function public.admin_prepare_user_deletion(uuid) to authenticated;
grant execute on function public.admin_attachment(uuid) to authenticated;
grant execute on function public.save_push_subscription(text, text, text, jsonb, text) to authenticated;
grant execute on function public.push_public_key() to authenticated;
grant execute on function public.push_take(text) to service_role;
grant execute on function public.push_keys(text) to service_role;
grant execute on function public.push_set_keys(text, text, text) to service_role;
grant execute on function public.push_forget(text, text[]) to service_role;
