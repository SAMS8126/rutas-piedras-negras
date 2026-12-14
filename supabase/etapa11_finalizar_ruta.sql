-- GEORECON 2.0 - Etapa 11: boton "Ruta finalizada" del asociado + notificacion
-- para el panel de Supervision.
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) El estado de "finalizada" vive en la misma fila de la asignacion -- no se
--    crea una tabla de notificaciones aparte (YAGNI): el panel de Supervision
--    ya puede consultar/filtrar directo sobre asignaciones_diarias gracias a
--    la policy "asignaciones_admin_all" que ya existia desde el schema inicial.
alter table public.asignaciones_diarias
  add column if not exists finalizada boolean not null default false,
  add column if not exists finalizada_en timestamptz,
  add column if not exists comentario_finalizacion text,
  add column if not exists visitas_al_finalizar integer,
  add column if not exists notificacion_vista boolean not null default false;

-- 2) RPC que llama el asociado (sin login) para cerrar su ruta del dia.
--    El numero de visitas se calcula AQUI, del lado del servidor, en vez de
--    confiar en lo que mande el navegador -- asi el dato que ve el admin no
--    se puede falsear desde la consola del celular.
create or replace function public.finalizar_ruta(
  p_asignacion_id uuid,
  p_comentario text
)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_numero_empleado text;
  v_ya_finalizada boolean;
  v_visitas integer;
begin
  -- Mismo criterio de "hoy" que reportar_ubicacion (zona America/Matamoros,
  -- ver etapa4_fix_zona_horaria.sql) -- si aqui se usara current_date a secas
  -- se reproduce el mismo bug que ya se corrigio ahi.
  select numero_empleado, finalizada into v_numero_empleado, v_ya_finalizada
  from public.asignaciones_diarias
  where id = p_asignacion_id
    and fecha = (now() at time zone 'America/Matamoros')::date
    and not eliminada;

  if v_numero_empleado is null then
    raise exception 'Esa asignacion no existe o no es de hoy';
  end if;

  if v_ya_finalizada then
    raise exception 'Esta ruta ya habia sido marcada como finalizada';
  end if;

  v_visitas := public.contar_visitas_hoy(v_numero_empleado);

  update public.asignaciones_diarias
  set finalizada = true,
      finalizada_en = now(),
      comentario_finalizacion = p_comentario,
      visitas_al_finalizar = v_visitas,
      notificacion_vista = false
  where id = p_asignacion_id;

  return v_visitas;
end;
$$;

-- Mismo patron que reportar_ubicacion: el asociado llama esto SIN login, la
-- validacion de "existe, es de hoy y no esta ya finalizada" vive adentro.
revoke all on function public.finalizar_ruta(uuid, text) from public;
grant execute on function public.finalizar_ruta(uuid, text) to anon;

-- Empuja a Supabase a refrescar su cache de funciones/columnas ahora mismo.
notify pgrst, 'reload schema';
