-- O RachaTrip passa a exigir conta de todo mundo (e-mail e senha ou Google).
-- Uma sessão anônima não vê, não lança e não entra em nenhuma viagem: as
-- funções que as regras de acesso (RLS) usam passam a ignorar essas sessões.

create or replace function private.trip_role(p_trip uuid)
returns public.trip_role
language sql stable security definer set search_path = ''
as $$
  select role from public.trip_members
  where trip_id = p_trip and user_id = (select auth.uid()) and not private.is_anonymous()
$$;

create or replace function private.is_trip_member(p_trip uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not private.is_anonymous() and exists (
    select 1 from public.trip_members
    where trip_id = p_trip and user_id = (select auth.uid())
  )
$$;

create or replace function private.is_trip_admin(p_trip uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not private.is_anonymous() and exists (
    select 1 from public.trip_members
    where trip_id = p_trip and user_id = (select auth.uid()) and role in ('owner', 'admin')
  )
$$;

create or replace function private.my_participant_id(p_trip uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select participant_id from public.trip_members
  where trip_id = p_trip and user_id = (select auth.uid()) and not private.is_anonymous()
$$;

-- Link pessoal e convite de administrador: só com conta.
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
  if v_user is null or private.is_anonymous() then
    raise exception 'Crie uma conta ou entre na sua para abrir o link.' using errcode = '42501';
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


create or replace function public.consume_ai_quota()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if private.is_anonymous()
     or not exists (select 1 from public.trip_members where user_id = (select auth.uid())) then
    raise exception 'Entre numa viagem para usar a leitura de cupons.' using errcode = '42501';
  end if;
  perform private.hit_rate_limit('ai_receipt', 20, interval '1 day');
end
$$;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text,
                                                         p_prefs jsonb default null, p_user_agent text default null)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null or private.is_anonymous() then
    raise exception 'Entre na sua conta para receber avisos.' using errcode = '42501';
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

-- Quem entrou antes por link, sem conta, sai das viagens e dos avisos.
-- A limpeza diária (rachatrip-limpeza) apaga essas sessões depois.
delete from public.push_subscriptions s using auth.users u where u.id = s.user_id and u.is_anonymous;
delete from public.trip_members m using auth.users u where u.id = m.user_id and u.is_anonymous;
