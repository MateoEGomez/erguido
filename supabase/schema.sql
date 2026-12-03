create table if not exists public.sesiones (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  iniciada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now(),
  segundos_activos integer not null default 0 check (segundos_activos >= 0),
  segundos_bien integer not null default 0 check (segundos_bien >= 0),
  alertas integer not null default 0 check (alertas >= 0),
  pausas integer not null default 0 check (pausas >= 0),
  distancia_promedio_cm integer,
  segundos_por_problema jsonb not null default '{}'::jsonb
);

alter table public.sesiones add column if not exists por_hora jsonb not null default '{}'::jsonb;

create index if not exists sesiones_usuario_fecha on public.sesiones (user_id, iniciada_en desc);

create table if not exists public.analisis_escritorio (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now(),
  puntaje integer not null check (puntaje between 0 and 100),
  resumen text not null default ''
);

alter table public.analisis_escritorio add column if not exists elementos jsonb not null default '{}'::jsonb;

create index if not exists analisis_usuario_fecha on public.analisis_escritorio (user_id, creado_en desc);

alter table public.sesiones enable row level security;
alter table public.analisis_escritorio enable row level security;

drop policy if exists "sesiones propias: ver" on public.sesiones;
drop policy if exists "sesiones propias: crear" on public.sesiones;
drop policy if exists "sesiones propias: actualizar" on public.sesiones;
drop policy if exists "sesiones propias: borrar" on public.sesiones;

create policy "sesiones propias: ver" on public.sesiones
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "sesiones propias: crear" on public.sesiones
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "sesiones propias: actualizar" on public.sesiones
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "sesiones propias: borrar" on public.sesiones
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "analisis propios: ver" on public.analisis_escritorio;
drop policy if exists "analisis propios: crear" on public.analisis_escritorio;
drop policy if exists "analisis propios: borrar" on public.analisis_escritorio;

create policy "analisis propios: ver" on public.analisis_escritorio
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "analisis propios: crear" on public.analisis_escritorio
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "analisis propios: borrar" on public.analisis_escritorio
  for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.preferencias (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  datos jsonb not null default '{}'::jsonb,
  actualizada_en timestamptz not null default now()
);

alter table public.preferencias enable row level security;

drop policy if exists "preferencias propias: ver" on public.preferencias;
drop policy if exists "preferencias propias: crear" on public.preferencias;
drop policy if exists "preferencias propias: actualizar" on public.preferencias;

create policy "preferencias propias: ver" on public.preferencias
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "preferencias propias: crear" on public.preferencias
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "preferencias propias: actualizar" on public.preferencias
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
