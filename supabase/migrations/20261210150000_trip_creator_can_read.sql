-- O upsert do PostgREST (insert ... on conflict do update) exige que a
-- linha nova passe na regra de leitura. A viagem recém-criada ainda não tem
-- o dono em trip_members quando essa verificação acontece, então quem
-- criou a viagem também precisa conseguir lê-la.
alter policy "Membros veem a viagem" on public.trips
  using (private.is_trip_member(id) or created_by = (select auth.uid()));
