-- GEORECON 2.0 - Etapa 15: Calculadora manual de incentivos (piloto).
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run
--
-- Contexto (Alex, 2026-12-18): Adriana pidio ver primero un "Simulador" (sin
-- guardar nada, solo para demostrar que la formula calcula bien) antes de
-- autorizar el piloto real. Una vez autorizado, el admin usa la
-- "Calculadora" para capturar el resultado real de la semana de cada
-- asociado (prellenado desde sus ventas/objetivo reales y la meta grupal ya
-- capturada en esta misma pagina), lo guarda, y lo exporta a XLS para
-- imprimir y que el asociado lo firme. Esta tabla tambien sirve de historial
-- para comparar semanas/armar un ranking mas adelante.
--
-- La formula (30/60 base, 45/90 objetivo personal, 50/100 + bono grupal) es
-- la MISMA que calcular_resumen_semana (etapa12) -- aqui solo se guarda el
-- resultado que el admin confirma a mano, no se recalcula sola despues.

create table if not exists public.incentivos_capturados (
  id                uuid primary key default gen_random_uuid(),
  numero_empleado   text not null references public.empleados(numero_empleado),
  semana_inicio     date not null,
  total_club        integer not null default 0,
  total_plus        integer not null default 0,
  objetivo_personal integer,
  personal_cumplido boolean not null default false,
  grupal_autorizado boolean not null default false,
  grupal_cumplido   boolean not null default false,
  tarifa_club       numeric not null,
  tarifa_plus       numeric not null,
  incentivo_total   numeric not null,
  notas             text,
  capturado_por     uuid references auth.users(id),
  capturado_en      timestamptz not null default now(),
  actualizado_en    timestamptz not null default now(),
  unique (numero_empleado, semana_inicio)
);

alter table public.incentivos_capturados enable row level security;

create policy "incentivos_capturados_admin_all" on public.incentivos_capturados
  for all using (public.is_admin()) with check (public.is_admin());

-- ===========================================================================
-- Semanas que ya tienen al menos una captura -- para llenar el selector de
-- "que semana exportar" sin tener que acordarse de fechas a mano.
-- ===========================================================================
create or replace function public.semanas_con_capturas()
returns table (semana_inicio date, total_capturas integer)
language sql
security definer
set search_path = public
as $$
  select c.semana_inicio, count(*)::integer
  from public.incentivos_capturados c
  group by c.semana_inicio
  order by c.semana_inicio desc;
$$;

revoke all on function public.semanas_con_capturas() from public;
grant execute on function public.semanas_con_capturas() to authenticated;

notify pgrst, 'reload schema';
