-- Ejecutar una vez en el editor SQL de Supabase.
create table if not exists public.consumos (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 periodo date not null check (extract(day from periodo) = 1),
 servicio text not null check (servicio in ('agua','electricidad')),
 consumo numeric(12,2) not null check (consumo >= 0),
 monto integer not null check (monto >= 0),
 created_at timestamptz not null default now(),
 unique(user_id,periodo,servicio)
);
alter table public.consumos enable row level security;
drop policy if exists "Cada usuario ve sus consumos" on public.consumos;
create policy "Cada usuario ve sus consumos" on public.consumos for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Cada usuario agrega sus consumos" on public.consumos;
create policy "Cada usuario agrega sus consumos" on public.consumos for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Cada usuario actualiza sus consumos" on public.consumos;
create policy "Cada usuario actualiza sus consumos" on public.consumos for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Cada usuario elimina sus consumos" on public.consumos;
create policy "Cada usuario elimina sus consumos" on public.consumos for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.consumos to authenticated;
grant usage, select on sequence public.consumos_id_seq to authenticated;
