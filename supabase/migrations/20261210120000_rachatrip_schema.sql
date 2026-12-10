-- RachaTrip: viagens compartilhadas com papéis, links pessoais e sincronização.
--
-- Modelo de acesso
--   owner        quem criou a viagem; tudo, inclusive nomear administradores
--   admin        tudo, menos mudar o papel do dono
--   participant  entra pelo link pessoal (usuário anônimo do Supabase Auth);
--                lança despesas, edita as próprias, registra pagamentos
--
-- Sincronização
--   Os ids são gerados no aparelho (offline). Cada linha tem `edited_at`
--   (hora da edição no aparelho), `updated_at` (hora em que chegou ao
--   servidor) e `deleted_at` (exclusão lógica, para propagar exclusões).
--   Vale a edição mais recente: uma atualização com `edited_at` mais antigo
--   que o da linha salva é ignorada.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Segredo usado para gerar os links. Nunca é exposto pela API.
create table private.settings (
  key text primary key,
  value text not null
);
revoke all on table private.settings from public, anon, authenticated;
-- Sem políticas: só o dono da tabela (as funções security definer) lê.
alter table private.settings enable row level security;
insert into private.settings (key, value)
values ('link_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create type public.trip_role as enum ('owner', 'admin', 'participant');
create type public.payment_status as enum ('pending', 'confirmed');
create type public.split_mode as enum ('equal', 'amounts', 'percent', 'weights');

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  destination text check (char_length(destination) <= 65),
  start_date date,
  end_date date,
  budget_cents bigint check (budget_cents > 0 and budget_cents <= 99999999999),
  category_budgets jsonb not null default '{}'::jsonb check (jsonb_typeof(category_budgets) = 'object'),
  admin_invite_version integer not null default 1,
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint trips_dates_check check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 56),
  color smallint not null default 0 check (color between 0 and 5),
  kind text not null default 'person' check (kind in ('person', 'fund')),
  pix_key text check (char_length(pix_key) <= 77),
  sort_key bigint not null default 0,
  link_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index participants_trip_id_idx on public.participants (trip_id);
create unique index participants_trip_name_key
  on public.participants (trip_id, lower(btrim(name)))
  where deleted_at is null;

create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.trip_role not null,
  participant_id uuid references public.participants (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index trip_members_user_id_idx on public.trip_members (user_id);
create index trip_members_participant_id_idx on public.trip_members (participant_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 100),
  cents bigint not null check (cents > 0 and cents <= 99999999999),
  category text not null check (category in ('lodging', 'food', 'transport', 'activity', 'shopping', 'other')),
  date date not null,
  payer_id uuid not null references public.participants (id),
  participant_ids uuid[] not null check (cardinality(participant_ids) between 1 and 200),
  split_mode public.split_mode not null default 'equal',
  split_values bigint[],
  currency char(3) not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  original_amount bigint check (original_amount > 0),
  rate numeric(20, 8) check (rate > 0),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index expenses_trip_id_idx on public.expenses (trip_id, updated_at);
create index expenses_payer_id_idx on public.expenses (payer_id);
create index expenses_created_by_idx on public.expenses (created_by);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  from_id uuid not null references public.participants (id),
  to_id uuid not null references public.participants (id),
  cents bigint not null check (cents > 0 and cents <= 99999999999),
  date date not null,
  note text check (char_length(note) <= 140),
  status public.payment_status not null default 'pending',
  confirmed_by uuid references auth.users (id),
  confirmed_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint payments_distinct_people check (from_id <> to_id)
);
create index payments_trip_id_idx on public.payments (trip_id, updated_at);
create index payments_from_id_idx on public.payments (from_id);
create index payments_to_id_idx on public.payments (to_id);
create index payments_created_by_idx on public.payments (created_by);
create index payments_confirmed_by_idx on public.payments (confirmed_by);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  expense_id uuid references public.expenses (id) on delete cascade,
  payment_id uuid references public.payments (id) on delete cascade,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint attachments_one_owner check ((expense_id is null) <> (payment_id is null)),
  constraint attachments_path_in_trip check (storage_path like trip_id::text || '/%')
);
create index attachments_trip_id_idx on public.attachments (trip_id, updated_at);
create index attachments_expense_id_idx on public.attachments (expense_id);
create index attachments_payment_id_idx on public.attachments (payment_id);
create index attachments_created_by_idx on public.attachments (created_by);

-- Histórico de atividades, preenchido por gatilhos.
create table public.activity (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_id uuid,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_trip_id_idx on public.activity (trip_id, id desc);
create index activity_actor_id_idx on public.activity (actor_id);

-- ---------------------------------------------------------------------------
-- Funções auxiliares das regras de acesso (schema privado, fora da API)
-- ---------------------------------------------------------------------------

create function private.trip_role(p_trip uuid)
returns public.trip_role
language sql stable security definer set search_path = ''
as $$
  select role from public.trip_members
  where trip_id = p_trip and user_id = (select auth.uid())
$$;

create function private.is_trip_member(p_trip uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip and user_id = (select auth.uid())
  )
$$;

create function private.is_trip_admin(p_trip uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip and user_id = (select auth.uid()) and role in ('owner', 'admin')
  )
$$;

create function private.my_participant_id(p_trip uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select participant_id from public.trip_members
  where trip_id = p_trip and user_id = (select auth.uid())
$$;

create function private.is_anonymous()
returns boolean
language sql stable set search_path = ''
as $$
  select coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
$$;

create function private.try_uuid(p_text text)
returns uuid
language plpgsql immutable set search_path = ''
as $$
begin
  return p_text::uuid;
exception when others then
  return null;
end
$$;

create function private.link_signature(p_kind text, p_id uuid, p_version integer)
returns text
language sql stable security definer set search_path = ''
as $$
  select left(
    translate(
      encode(
        extensions.hmac(
          p_kind || ':' || p_id::text || ':' || p_version::text,
          (select value from private.settings where key = 'link_secret'),
          'sha256'
        ),
        'base64'
      ),
      '+/=', '-_'
    ),
    32
  )
$$;

revoke all on all functions in schema private from public;
grant execute on function private.trip_role(uuid) to authenticated;
grant execute on function private.is_trip_member(uuid) to authenticated;
grant execute on function private.is_trip_admin(uuid) to authenticated;
grant execute on function private.my_participant_id(uuid) to authenticated;
grant execute on function private.is_anonymous() to authenticated;
grant execute on function private.try_uuid(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Gatilhos
-- ---------------------------------------------------------------------------

-- Última edição vence; carimba a chegada ao servidor.
create function private.touch_row()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- Relógio do aparelho adiantado não pode vencer edições futuras.
  if new.edited_at > now() + interval '5 minutes' then
    new.edited_at := now();
  end if;
  if tg_op = 'UPDATE' then
    if new.edited_at < old.edited_at then
      return old;
    end if;
    new.created_at := old.created_at;
    if to_jsonb(old) ? 'created_by' then
      new := jsonb_populate_record(new, jsonb_build_object('created_by', to_jsonb(old) -> 'created_by'));
    end if;
  end if;
  new.updated_at := now();
  return new;
end
$$;

create trigger trips_touch before insert or update on public.trips
  for each row execute function private.touch_row();
create trigger participants_touch before insert or update on public.participants
  for each row execute function private.touch_row();
create trigger expenses_touch before insert or update on public.expenses
  for each row execute function private.touch_row();
create trigger payments_touch before insert or update on public.payments
  for each row execute function private.touch_row();
create trigger attachments_touch before insert or update on public.attachments
  for each row execute function private.touch_row();

-- Quem cria a viagem vira dono.
create function private.add_trip_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.trip_members (trip_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (trip_id, user_id) do update set role = 'owner';
  return new;
end
$$;
create trigger trips_add_owner after insert on public.trips
  for each row execute function private.add_trip_owner();

-- O id da viagem e o criador não mudam.
create function private.keep_trip_identity()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.trip_id is distinct from old.trip_id then
    raise exception 'Não é possível mover um registro para outra viagem.' using errcode = '42501';
  end if;
  return new;
end
$$;
create trigger participants_keep_trip before update on public.participants
  for each row execute function private.keep_trip_identity();
create trigger expenses_keep_trip before update on public.expenses
  for each row execute function private.keep_trip_identity();
create trigger payments_keep_trip before update on public.payments
  for each row execute function private.keep_trip_identity();
create trigger attachments_keep_trip before update on public.attachments
  for each row execute function private.keep_trip_identity();

-- Participante comum só altera a própria chave Pix.
create function private.guard_participant()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if private.is_trip_admin(new.trip_id) then
    return new;
  end if;
  if new.name is distinct from old.name
     or new.color is distinct from old.color
     or new.kind is distinct from old.kind
     or new.sort_key is distinct from old.sort_key
     or new.link_version is distinct from old.link_version
     or new.deleted_at is distinct from old.deleted_at then
    raise exception 'Somente administradores alteram participantes.' using errcode = '42501';
  end if;
  return new;
end
$$;
create trigger participants_guard before update on public.participants
  for each row execute function private.guard_participant();

-- Despesa: participantes da mesma viagem, sem repetição, rateio coerente.
create function private.validate_expense()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_count integer := cardinality(new.participant_ids);
  v_sum numeric;
begin
  if (select count(*) from public.participants
      where trip_id = new.trip_id and id = any (new.participant_ids)) <> v_count
     or (select count(distinct value) from unnest(new.participant_ids) as value) <> v_count then
    raise exception 'O rateio deve ter participantes desta viagem, sem repetição.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.participants where trip_id = new.trip_id and id = new.payer_id) then
    raise exception 'O pagador não pertence a esta viagem.' using errcode = '23514';
  end if;
  if new.split_mode = 'equal' then
    if new.split_values is not null then
      raise exception 'Rateio igual não usa valores.' using errcode = '23514';
    end if;
  else
    if new.split_values is null
       or cardinality(new.split_values) <> v_count
       or exists (select 1 from unnest(new.split_values) as value where value < 0) then
      raise exception 'Informe um valor para cada participante do rateio.' using errcode = '23514';
    end if;
    select sum(value) into v_sum from unnest(new.split_values) as value;
    if (new.split_mode = 'amounts' and v_sum <> new.cents)
       or (new.split_mode = 'percent' and v_sum <> 10000)
       or (new.split_mode = 'weights' and v_sum <= 0) then
      raise exception 'Os valores do rateio não fecham com o total.' using errcode = '23514';
    end if;
  end if;
  if (new.currency = 'BRL') <> (new.original_amount is null and new.rate is null) then
    raise exception 'Despesas em outra moeda precisam do valor original e da cotação.' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger expenses_validate before insert or update on public.expenses
  for each row execute function private.validate_expense();

-- Pagamento: pessoas da viagem; quem só pagou registra como pendente.
create function private.guard_payment()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_admin boolean := private.is_trip_admin(new.trip_id);
  v_me uuid := private.my_participant_id(new.trip_id);
begin
  if (select count(*) from public.participants
      where trip_id = new.trip_id and id in (new.from_id, new.to_id)) <> 2 then
    raise exception 'O pagamento deve ser entre pessoas desta viagem.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and not v_admin then
    -- Mudou valor ou pessoas de um pagamento confirmado: volta a pendente.
    if old.status = 'confirmed'
       and (new.cents, new.from_id, new.to_id) is distinct from (old.cents, old.from_id, old.to_id) then
      new.status := 'pending';
    end if;
  end if;
  if new.status = 'confirmed' and not v_admin and new.to_id is distinct from v_me
     and (tg_op = 'INSERT' or old.status <> 'confirmed') then
    new.status := 'pending';
  end if;
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status <> 'confirmed') then
    new.confirmed_by := auth.uid();
    new.confirmed_at := now();
  elsif new.status = 'pending' then
    new.confirmed_by := null;
    new.confirmed_at := null;
  end if;
  return new;
end
$$;
create trigger payments_guard before insert or update on public.payments
  for each row execute function private.guard_payment();

-- Histórico. Usa jsonb porque o mesmo gatilho serve a tabelas diferentes.
create function private.log_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_entity text := tg_argv[0];
  v_new jsonb := to_jsonb(new);
  v_old jsonb := to_jsonb(old);
  v_ignored text[] := array['updated_at', 'edited_at', 'link_version', 'admin_invite_version'];
  v_action text;
  v_summary jsonb;
begin
  if tg_op = 'INSERT' then
    v_action := v_entity || '.created';
  elsif v_new ->> 'deleted_at' is not null and v_old ->> 'deleted_at' is null then
    v_action := v_entity || '.deleted';
  elsif v_entity = 'payment' and v_new ->> 'status' = 'confirmed' and v_old ->> 'status' <> 'confirmed' then
    v_action := 'payment.confirmed';
  elsif (v_new - v_ignored) = (v_old - v_ignored) then
    return null;
  else
    v_action := v_entity || '.updated';
  end if;

  v_summary := case v_entity
    when 'expense' then jsonb_build_object('description', v_new -> 'description', 'cents', v_new -> 'cents', 'payer_id', v_new -> 'payer_id')
    when 'payment' then jsonb_build_object('cents', v_new -> 'cents', 'from_id', v_new -> 'from_id', 'to_id', v_new -> 'to_id')
    when 'attachment' then jsonb_build_object('expense_id', v_new -> 'expense_id', 'payment_id', v_new -> 'payment_id')
    else jsonb_build_object('name', v_new -> 'name')
  end;

  insert into public.activity (trip_id, actor_id, action, entity_id, summary)
  values (
    coalesce((v_new ->> 'trip_id')::uuid, (v_new ->> 'id')::uuid),
    auth.uid(),
    v_action,
    (v_new ->> 'id')::uuid,
    v_summary
  );
  return null;
end
$$;
create trigger trips_log after insert or update on public.trips
  for each row execute function private.log_activity('trip');
create trigger participants_log after insert or update on public.participants
  for each row execute function private.log_activity('participant');
create trigger expenses_log after insert or update on public.expenses
  for each row execute function private.log_activity('expense');
create trigger payments_log after insert or update on public.payments
  for each row execute function private.log_activity('payment');
create trigger attachments_log after insert or update on public.attachments
  for each row execute function private.log_activity('attachment');

-- ---------------------------------------------------------------------------
-- Regras de acesso (RLS)
-- ---------------------------------------------------------------------------

alter table public.trips enable row level security;
alter table public.participants enable row level security;
alter table public.trip_members enable row level security;
alter table public.expenses enable row level security;
alter table public.payments enable row level security;
alter table public.attachments enable row level security;
alter table public.activity enable row level security;

create policy "Membros veem a viagem" on public.trips
  for select to authenticated using (private.is_trip_member(id));
create policy "Contas permanentes criam viagens" on public.trips
  for insert to authenticated
  with check (created_by = (select auth.uid()) and not private.is_anonymous());
create policy "Administradores editam a viagem" on public.trips
  for update to authenticated
  using (private.is_trip_admin(id)) with check (private.is_trip_admin(id));

create policy "Membros veem os participantes" on public.participants
  for select to authenticated using (private.is_trip_member(trip_id));
create policy "Administradores cadastram participantes" on public.participants
  for insert to authenticated with check (private.is_trip_admin(trip_id));
create policy "Administradores ou a própria pessoa editam" on public.participants
  for update to authenticated
  using (private.is_trip_admin(trip_id) or id = private.my_participant_id(trip_id))
  with check (private.is_trip_admin(trip_id) or id = private.my_participant_id(trip_id));

create policy "Membros veem quem participa" on public.trip_members
  for select to authenticated using (private.is_trip_member(trip_id));

create policy "Membros veem as despesas" on public.expenses
  for select to authenticated using (private.is_trip_member(trip_id));
create policy "Membros lançam despesas" on public.expenses
  for insert to authenticated
  with check (private.is_trip_member(trip_id) and created_by = (select auth.uid()));
create policy "Administradores ou o autor editam despesas" on public.expenses
  for update to authenticated
  using (private.is_trip_admin(trip_id) or created_by = (select auth.uid()))
  with check (private.is_trip_admin(trip_id) or created_by = (select auth.uid()));

create policy "Membros veem os pagamentos" on public.payments
  for select to authenticated using (private.is_trip_member(trip_id));
create policy "Envolvidos ou administradores registram pagamentos" on public.payments
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      private.is_trip_admin(trip_id)
      or (private.is_trip_member(trip_id)
          and private.my_participant_id(trip_id) in (from_id, to_id))
    )
  );
create policy "Administradores ou o autor editam pagamentos" on public.payments
  for update to authenticated
  using (private.is_trip_admin(trip_id) or created_by = (select auth.uid()))
  with check (private.is_trip_admin(trip_id) or created_by = (select auth.uid()));

create policy "Administradores veem todos os comprovantes; cada um vê os seus" on public.attachments
  for select to authenticated
  using (private.is_trip_admin(trip_id) or created_by = (select auth.uid()));
create policy "Membros enviam comprovantes" on public.attachments
  for insert to authenticated
  with check (private.is_trip_member(trip_id) and created_by = (select auth.uid()));
create policy "Administradores ou o autor editam comprovantes" on public.attachments
  for update to authenticated
  using (private.is_trip_admin(trip_id) or created_by = (select auth.uid()))
  with check (private.is_trip_admin(trip_id) or created_by = (select auth.uid()));

create policy "Membros veem o histórico" on public.activity
  for select to authenticated using (private.is_trip_member(trip_id));

-- Permissões de tabela: só o necessário para o papel autenticado.
revoke all on public.trips, public.participants, public.trip_members, public.expenses,
  public.payments, public.attachments, public.activity from anon;
revoke insert, update, delete, truncate on public.trip_members, public.activity from authenticated;
revoke delete, truncate on public.trips, public.participants, public.expenses,
  public.payments, public.attachments from authenticated;

-- ---------------------------------------------------------------------------
-- Funções chamadas pelo app (RPC)
-- ---------------------------------------------------------------------------

-- Link pessoal de um participante: p.<id>.<assinatura>. Só administradores.
create function public.participant_link_code(p_participant uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_trip uuid;
  v_version integer;
begin
  select trip_id, link_version into v_trip, v_version
  from public.participants where id = p_participant and deleted_at is null and kind = 'person';
  if v_trip is null or not private.is_trip_admin(v_trip) then
    raise exception 'Somente administradores geram links.' using errcode = '42501';
  end if;
  return 'p.' || p_participant::text || '.' || private.link_signature('p', p_participant, v_version);
end
$$;

-- Gera um link novo: o antigo para de funcionar e os aparelhos que
-- entraram por ele perdem o acesso.
create function public.rotate_participant_link(p_participant uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_trip uuid;
begin
  select trip_id into v_trip from public.participants where id = p_participant;
  if v_trip is null or not private.is_trip_admin(v_trip) then
    raise exception 'Somente administradores geram links.' using errcode = '42501';
  end if;
  update public.participants
  set link_version = link_version + 1, edited_at = now()
  where id = p_participant;
  delete from public.trip_members
  where trip_id = v_trip and participant_id = p_participant and role = 'participant';
  return public.participant_link_code(p_participant);
end
$$;

-- Convite de administrador: a.<id da viagem>.<assinatura>.
create function public.admin_invite_code(p_trip uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_version integer;
begin
  if not private.is_trip_admin(p_trip) then
    raise exception 'Somente administradores convidam administradores.' using errcode = '42501';
  end if;
  select admin_invite_version into v_version from public.trips where id = p_trip;
  return 'a.' || p_trip::text || '.' || private.link_signature('a', p_trip, v_version);
end
$$;

create function public.rotate_admin_invite(p_trip uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_trip_admin(p_trip) then
    raise exception 'Somente administradores convidam administradores.' using errcode = '42501';
  end if;
  update public.trips set admin_invite_version = admin_invite_version + 1, edited_at = now() where id = p_trip;
  return public.admin_invite_code(p_trip);
end
$$;

-- Entra numa viagem com um link pessoal ou um convite de administrador.
create function public.claim_link(p_code text)
returns table (trip_id uuid, role public.trip_role, participant_id uuid)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_parts text[] := string_to_array(btrim(p_code), '.');
  v_id uuid;
  v_trip uuid;
  v_version integer;
  v_current public.trip_role;
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Entre antes de usar o link.' using errcode = '42501';
  end if;
  if cardinality(v_parts) <> 3 or v_parts[1] not in ('p', 'a') then
    raise exception 'Link inválido.' using errcode = '22023';
  end if;
  v_id := private.try_uuid(v_parts[2]);
  if v_id is null then
    raise exception 'Link inválido.' using errcode = '22023';
  end if;

  if v_parts[1] = 'p' then
    select p.trip_id, p.link_version into v_trip, v_version
    from public.participants p
    where p.id = v_id and p.deleted_at is null and p.kind = 'person';
    if v_trip is null or v_parts[3] <> private.link_signature('p', v_id, v_version) then
      raise exception 'Este link não vale mais. Peça um novo ao administrador.' using errcode = '42501';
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
      raise exception 'Este convite não vale mais. Peça um novo ao administrador.' using errcode = '42501';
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

-- Administrador marca qual participante ele é (para ver o próprio extrato).
create function public.set_my_participant(p_trip uuid, p_participant uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_trip_admin(p_trip) then
    raise exception 'Use o seu link pessoal para escolher quem você é.' using errcode = '42501';
  end if;
  if p_participant is not null and not exists (
    select 1 from public.participants where id = p_participant and trip_id = p_trip and kind = 'person'
  ) then
    raise exception 'Participante não encontrado.' using errcode = '22023';
  end if;
  update public.trip_members set participant_id = p_participant, updated_at = now()
  where trip_id = p_trip and user_id = auth.uid();
end
$$;

-- Confirma um pagamento recebido.
create function public.confirm_payment(p_payment uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
begin
  select * into v_payment from public.payments where id = p_payment and deleted_at is null;
  if v_payment.id is null then
    raise exception 'Pagamento não encontrado.' using errcode = '22023';
  end if;
  if not (private.is_trip_admin(v_payment.trip_id) or private.my_participant_id(v_payment.trip_id) = v_payment.to_id) then
    raise exception 'Só quem recebeu ou um administrador confirma o pagamento.' using errcode = '42501';
  end if;
  update public.payments
  set status = 'confirmed', confirmed_by = auth.uid(), confirmed_at = now(), edited_at = now()
  where id = p_payment;
end
$$;

-- Membros da viagem, com e-mail visível só para administradores.
create function public.list_members(p_trip uuid)
returns table (user_id uuid, role public.trip_role, participant_id uuid, email text, is_anonymous boolean, joined_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not private.is_trip_member(p_trip) then
    raise exception 'Você não participa desta viagem.' using errcode = '42501';
  end if;
  return query
  select m.user_id, m.role, m.participant_id,
         case when private.is_trip_admin(p_trip) then u.email::text end,
         coalesce(u.is_anonymous, false), m.created_at
  from public.trip_members m
  join auth.users u on u.id = m.user_id
  where m.trip_id = p_trip
  order by m.role, m.created_at;
end
$$;

-- Dono muda papéis; administradores removem participantes da lista de acesso.
create function public.set_member_role(p_trip uuid, p_user uuid, p_role public.trip_role)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.trip_role(p_trip) is distinct from 'owner' then
    raise exception 'Somente o dono muda papéis.' using errcode = '42501';
  end if;
  if p_role = 'owner' or p_user = auth.uid() then
    raise exception 'O papel de dono não pode ser transferido aqui.' using errcode = '42501';
  end if;
  if p_role = 'admin' and coalesce((select is_anonymous from auth.users where id = p_user), true) then
    raise exception 'Administradores precisam entrar com e-mail.' using errcode = '42501';
  end if;
  update public.trip_members set role = p_role, updated_at = now()
  where trip_id = p_trip and user_id = p_user and role <> 'owner';
end
$$;

create function public.remove_member(p_trip uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_target public.trip_role;
begin
  select role into v_target from public.trip_members where trip_id = p_trip and user_id = p_user;
  if v_target is null then
    return;
  end if;
  if v_target = 'owner'
     or (v_target = 'admin' and private.trip_role(p_trip) is distinct from 'owner' and p_user <> auth.uid())
     or (not private.is_trip_admin(p_trip) and p_user <> auth.uid()) then
    raise exception 'Você não pode remover este acesso.' using errcode = '42501';
  end if;
  delete from public.trip_members where trip_id = p_trip and user_id = p_user;
end
$$;

-- Tudo o que mudou nas viagens do usuário desde `p_since`, numa chamada.
-- Roda com as permissões de quem chama (RLS se aplica).
create function public.pull_changes(p_since timestamptz default null)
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
    'participants', coalesce((select jsonb_agg(to_jsonb(p) - 'link_version') from public.participants p
      where p.trip_id in (select trip_id from mine) and (p_since is null or p.updated_at > p_since)), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(to_jsonb(e)) from public.expenses e
      where e.trip_id in (select trip_id from mine) and (p_since is null or e.updated_at > p_since)), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(to_jsonb(p)) from public.payments p
      where p.trip_id in (select trip_id from mine) and (p_since is null or p.updated_at > p_since)), '[]'::jsonb),
    'attachments', coalesce((select jsonb_agg(to_jsonb(a)) from public.attachments a
      where a.trip_id in (select trip_id from mine) and (p_since is null or a.updated_at > p_since)), '[]'::jsonb)
  )
$$;

revoke all on function public.participant_link_code(uuid) from public, anon;
revoke all on function public.rotate_participant_link(uuid) from public, anon;
revoke all on function public.admin_invite_code(uuid) from public, anon;
revoke all on function public.rotate_admin_invite(uuid) from public, anon;
revoke all on function public.claim_link(text) from public, anon;
revoke all on function public.set_my_participant(uuid, uuid) from public, anon;
revoke all on function public.confirm_payment(uuid) from public, anon;
revoke all on function public.list_members(uuid) from public, anon;
revoke all on function public.set_member_role(uuid, uuid, public.trip_role) from public, anon;
revoke all on function public.remove_member(uuid, uuid) from public, anon;
revoke all on function public.pull_changes(timestamptz) from public, anon;
grant execute on function public.participant_link_code(uuid) to authenticated;
grant execute on function public.rotate_participant_link(uuid) to authenticated;
grant execute on function public.admin_invite_code(uuid) to authenticated;
grant execute on function public.rotate_admin_invite(uuid) to authenticated;
grant execute on function public.claim_link(text) to authenticated;
grant execute on function public.set_my_participant(uuid, uuid) to authenticated;
grant execute on function public.confirm_payment(uuid) to authenticated;
grant execute on function public.list_members(uuid) to authenticated;
grant execute on function public.set_member_role(uuid, uuid, public.trip_role) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.pull_changes(timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Comprovantes (Storage): pasta = id da viagem
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "Comprovantes: administradores e autores leem" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (
      private.is_trip_admin(private.try_uuid((storage.foldername(name))[1]))
      or owner_id = (select auth.uid())::text
    )
  );
create policy "Comprovantes: membros enviam" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and private.is_trip_member(private.try_uuid((storage.foldername(name))[1]))
  );
create policy "Comprovantes: administradores e autores apagam" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts'
    and (
      private.is_trip_admin(private.try_uuid((storage.foldername(name))[1]))
      or owner_id = (select auth.uid())::text
    )
  );
