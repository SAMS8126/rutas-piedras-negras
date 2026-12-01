-- GEORECON 2.0 - Etapa 3: permisos minimos para que el asociado (SIN login)
-- pueda consultar su ruta del dia tecleando su numero de empleado.
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run.

-- Cualquiera con la anon key podria, en teoria, leer TODAS las asignaciones
-- de HOY (no el historial, eso sigue protegido solo para el admin). Es una
-- limitante aceptada desde la Etapa 1: el numero de empleado es identificacion,
-- no autenticacion fuerte. Nunca se exponen nombres (tabla empleados) ni datos
-- de GPS (tabla reportes_gps) por esta via -- esas siguen 100% cerradas.
create policy "asociado_lee_asignaciones_de_hoy" on public.asignaciones_diarias
  for select
  using (fecha = current_date and not eliminada);

-- El catalogo de rutas ya es publico hoy en indice_rutas.json, asi que no hay
-- riesgo nuevo en dejarlo consultar sin login.
create policy "asociado_lee_catalogo_rutas" on public.rutas_catalogo
  for select
  using (activa = true);
