-- GEORECON 2.0 - Etapa 17: cobertura del catalogo de rutas (las 893).
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run
--
-- Contexto (Alex, 2026-12-18): esto es DISTINTO del "Ruta finalizada" que ya
-- existe (etapa11) -- ese es por DIA y por ASIGNACION ("hoy termine de
-- trabajar"). Esto nuevo es a nivel de CATALOGO: una ruta de las 893 puede
-- necesitar varios dias/varias visitas antes de darse por completamente
-- trabajada, asi que la decision de "esta ruta ya quedo lista para
-- siempre, no se debe volver a asignar" la toma el ADMIN a mano, desde el
-- panel nuevo de Supervision (Cobertura de rutas).
--
-- No hace falta tabla ni policy nueva: rutas_catalogo ya tiene RLS con la
-- policy "rutas_admin_all" (ver schema.sql) que le da al admin control total
-- sobre esta tabla, incluyendo estas columnas nuevas.

alter table public.rutas_catalogo
  add column if not exists finalizada boolean not null default false,
  add column if not exists finalizada_en timestamptz,
  add column if not exists finalizada_por uuid references auth.users(id);

notify pgrst, 'reload schema';
