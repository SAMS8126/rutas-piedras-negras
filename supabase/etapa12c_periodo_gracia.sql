-- GEORECON 2.0 - Etapa 12c: periodo de gracia para el bloqueo de objetivo
-- personal, porque la funcionalidad se lanzo a media semana (14-dic-2026).
--
-- Sin esto, TODOS los asociados quedarian bloqueados ahorita mismo: la
-- ventana de captura de la semana actual (viernes 11-dic 4pm a sabado 12-dic
-- 12pm) ya paso antes de que este codigo existiera, asi que nadie pudo
-- haber capturado su objetivo a tiempo.
--
-- Con este cambio, el bloqueo real NO se activa hasta la semana que arranca
-- el sabado 19-dic-2026 (cuya ventana de captura, viernes 18-dic 4pm a
-- sabado 19-dic 12pm, si es una oportunidad justa). Antes de esa fecha,
-- nadie se bloquea aunque no tenga objetivo -- el resto de la app
-- (pantalla de captura, incentivo acumulado, etc.) sigue funcionando igual.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

create or replace function public.estado_objetivo_actual(p_numero_empleado text)
returns table (
  semana_inicio date,
  ventana_abierta boolean,
  objetivo_personal integer,
  estatus text,
  motivo_rechazo text,
  bloqueado boolean,
  vista_asociado boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hoy date := (now() at time zone 'America/Matamoros')::date;
  v_dow int := extract(dow from v_hoy)::int;
  v_hora numeric := extract(hour from (now() at time zone 'America/Matamoros'))
                  + extract(minute from (now() at time zone 'America/Matamoros')) / 60.0;
  v_semana date := public.semana_inicio_de(v_hoy);
  v_ventana boolean := (v_dow = 6 and v_hora < 12);
  -- Periodo de gracia, ver nota arriba. Confirmado con Alex, 2026-12-14.
  v_fecha_activacion_bloqueo constant date := '2026-12-19';
  v_obj record;
begin
  select o.* into v_obj
  from public.objetivos_semanales o
  where o.numero_empleado = p_numero_empleado and o.semana_inicio = v_semana;

  return query select
    v_semana,
    v_ventana,
    v_obj.objetivo_personal,
    v_obj.estatus,
    v_obj.motivo_rechazo,
    ((v_obj.estatus is null or v_obj.estatus = 'RECHAZADO') and not v_ventana and v_semana >= v_fecha_activacion_bloqueo),
    coalesce(v_obj.vista_asociado, true);
end;
$$;

notify pgrst, 'reload schema';
