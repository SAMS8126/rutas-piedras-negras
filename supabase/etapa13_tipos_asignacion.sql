-- GEORECON 2.0 - Piedras Negras - Etapa 13: tipos de asignacion
-- (cambaceo / modulo / operadora)
--
-- Pedido de Alex (2026-12-15): hasta ahora el panel admin SOLO sabia
-- asignar "ruta de cambaceo" (siempre referenciando rutas_catalogo). Se
-- necesita poder asignar tambien:
--   - modulo:    instalacion en una empresa del catalogo B2B (o una
--                empresa libre, si el modulo no esta en ese catalogo)
--   - operadora: asignacion a una de las 4 tiendas propias (Walmart Las
--                Fuentes, Walmart Republica, Bodega Aurrera Villa Real,
--                Bodega Aurrera Piedras Negras)
--
-- Para "modulo"/"operadora" no hay ruta que caminar, asi que ruta_id se
-- vuelve opcional y se guarda el nombre del lugar en lugar_nombre. El
-- CHECK de abajo evita guardar una fila a medias (ej. cambaceo sin ruta,
-- o modulo sin nombre de lugar).
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) ruta_id ya no es obligatorio (modulo/operadora no tienen ruta)
alter table public.asignaciones_diarias
  alter column ruta_id drop not null;

-- 2) Nuevas columnas
alter table public.asignaciones_diarias
  add column if not exists tipo_asignacion text not null default 'cambaceo',
  add column if not exists lugar_nombre text;

alter table public.asignaciones_diarias
  drop constraint if exists asignaciones_diarias_tipo_asignacion_check;
alter table public.asignaciones_diarias
  add constraint asignaciones_diarias_tipo_asignacion_check
  check (tipo_asignacion in ('cambaceo', 'modulo', 'operadora'));

-- 3) Coherencia: cambaceo SIEMPRE con ruta y sin lugar_nombre;
--    modulo/operadora SIEMPRE con lugar_nombre y sin ruta.
alter table public.asignaciones_diarias
  drop constraint if exists asignaciones_diarias_coherencia_tipo_check;
alter table public.asignaciones_diarias
  add constraint asignaciones_diarias_coherencia_tipo_check
  check (
    (tipo_asignacion = 'cambaceo' and ruta_id is not null and lugar_nombre is null)
    or
    (tipo_asignacion in ('modulo', 'operadora') and ruta_id is null and lugar_nombre is not null)
  );

-- 4) El UNIQUE original era (fecha, numero_empleado, ruta_id). Con
--    ruta_id/lugar_nombre ahora nulos segun el tipo, un UNIQUE normal no
--    sirve (Postgres trata NULL como "distinto" siempre, asi que nunca
--    bloquearia duplicados de modulo/operadora). Se reemplaza por un
--    indice unico con coalesce para tratar NULL de forma consistente.
alter table public.asignaciones_diarias
  drop constraint if exists asignaciones_diarias_fecha_numero_empleado_ruta_id_key;

drop index if exists idx_asignaciones_unica;
create unique index idx_asignaciones_unica on public.asignaciones_diarias (
  fecha,
  numero_empleado,
  tipo_asignacion,
  coalesce(ruta_id, ''),
  coalesce(lugar_nombre, '')
);

notify pgrst, 'reload schema';
