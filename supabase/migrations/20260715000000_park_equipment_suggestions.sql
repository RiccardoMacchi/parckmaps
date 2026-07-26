-- =====================================================================
-- FitTracker · Proposte attrezzi per i parchi
--
-- Chiunque può proporre un attrezzo mancante con un click; la proposta
-- resta "pending" finché un moderatore (park_admins) non la conferma o
-- rifiuta con un click. I moderatori possono anche aggiungere un
-- attrezzo direttamente, senza passare dalla proposta.
--
-- Eseguire nel SQL Editor DOPO 20260713000000_parks.sql.
-- Idempotente: può essere rieseguito.
-- =====================================================================

-- ------------------- park_equipment_suggestions ----------------------
create table if not exists public.park_equipment_suggestions (
  id             uuid primary key default gen_random_uuid(),
  park_id        uuid not null references public.parks (id) on delete cascade,
  equipment_type text not null check (equipment_type in (
    'pull_up_bar', 'parallel_bars', 'low_bar', 'monkey_bars', 'rings',
    'wall_bars', 'dip_station', 'ab_bench', 'push_up_bars',
    'human_flag_pole', 'squat_station', 'other'
  )),
  suggested_by   uuid references auth.users (id) on delete set null,
  status         text not null default 'pending'
                   check (status in ('pending', 'approved', 'rejected')),
  created_at     timestamptz not null default now(),
  reviewed_by    uuid references auth.users (id) on delete set null,
  reviewed_at    timestamptz
);

-- Una sola proposta pending per (parco, attrezzo): il click di un
-- secondo utente sulla stessa proposta è un no-op, non un duplicato.
create unique index if not exists park_equipment_suggestions_pending_uniq
  on public.park_equipment_suggestions (park_id, equipment_type)
  where status = 'pending';

create index if not exists park_equipment_suggestions_park_idx
  on public.park_equipment_suggestions (park_id, status);

-- ------------------------------- RLS ---------------------------------
alter table public.park_equipment_suggestions enable row level security;

-- Lettura: tutti gli utenti autenticati vedono le proposte pending
-- (per mostrare "già proposto"); le proprie e quelle chiuse le vedono
-- solo autore e moderatori.
drop policy if exists "park_eq_sugg_select" on public.park_equipment_suggestions;
create policy "park_eq_sugg_select" on public.park_equipment_suggestions
  for select to authenticated
  using (
    status = 'pending'
    or suggested_by = auth.uid()
    or public.is_park_admin()
  );

-- Scrittura diretta vietata: si passa SOLO dalle RPC qui sotto
-- (security definer), che validano input e permessi.

-- ------------------------------- RPC ---------------------------------

-- Un click utente: propone un attrezzo. Idempotente: se esiste già una
-- proposta pending identica, o l'attrezzo è già presente, non fa nulla.
create or replace function public.suggest_park_equipment(
  target_park_id uuid,
  equipment text
)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if equipment not in (
    'pull_up_bar', 'parallel_bars', 'low_bar', 'monkey_bars', 'rings',
    'wall_bars', 'dip_station', 'ab_bench', 'push_up_bars',
    'human_flag_pole', 'squat_station', 'other'
  ) then
    raise exception 'invalid equipment %', equipment;
  end if;
  -- Attrezzo già presente sul parco: niente da proporre.
  if exists (
    select 1 from public.park_equipment
    where park_id = target_park_id and equipment_type = equipment
  ) then
    return;
  end if;
  insert into public.park_equipment_suggestions (park_id, equipment_type, suggested_by)
  values (target_park_id, equipment, auth.uid())
  on conflict (park_id, equipment_type) where status = 'pending' do nothing;
end;
$$;

-- Un click moderatore: conferma (approve = true) o rifiuta una proposta.
-- Alla conferma l'attrezzo viene aggiunto al parco.
create or replace function public.admin_review_equipment_suggestion(
  suggestion_id uuid,
  approve boolean
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  sugg record;
begin
  if not public.is_park_admin() then
    raise exception 'not authorized';
  end if;
  select * into sugg
  from public.park_equipment_suggestions
  where id = suggestion_id and status = 'pending'
  for update;
  if not found then
    raise exception 'suggestion not found or already reviewed';
  end if;
  if approve then
    insert into public.park_equipment (park_id, equipment_type)
    values (sugg.park_id, sugg.equipment_type)
    on conflict (park_id, equipment_type) do nothing;
  end if;
  update public.park_equipment_suggestions
  set status = case when approve then 'approved' else 'rejected' end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = suggestion_id;
end;
$$;

-- Un click moderatore: aggiunge un attrezzo direttamente. Chiude come
-- approvata l'eventuale proposta pending corrispondente.
create or replace function public.admin_add_park_equipment(
  target_park_id uuid,
  equipment text
)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_park_admin() then
    raise exception 'not authorized';
  end if;
  if equipment not in (
    'pull_up_bar', 'parallel_bars', 'low_bar', 'monkey_bars', 'rings',
    'wall_bars', 'dip_station', 'ab_bench', 'push_up_bars',
    'human_flag_pole', 'squat_station', 'other'
  ) then
    raise exception 'invalid equipment %', equipment;
  end if;
  insert into public.park_equipment (park_id, equipment_type)
  values (target_park_id, equipment)
  on conflict (park_id, equipment_type) do nothing;
  update public.park_equipment_suggestions
  set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
  where park_id = target_park_id and equipment_type = equipment and status = 'pending';
end;
$$;
