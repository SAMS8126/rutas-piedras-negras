-- GEORECON 2.0 - Etapa 19: pausar el candado de objetivo personal durante
-- la captura libre de temporada (ver etapa18).
--
-- Pedido de Alex (2026-12-29): con la captura libre activa (hoy al
-- 6-ene-2027, sin ruta ni GPS), el candado de "captura tu objetivo semanal
-- o te quedas bloqueado" (etapa12/etapa12c/etapa16) sigue activo y les esta
-- pegando a los asociados -- no tiene sentido exigirles un objetivo semanal
-- formal mientras estan en modo "captura libre" sin ruta asignada.
--
-- Alex todavia no decide CUANDO exactamente se retoma el objetivo semanal
-- normal (dijo "aun esta por verse ese tema"), asi que por ahora empujo la
-- fecha de activacion del bloqueo al sabado 9-ene-2027 -- es el primer
-- sabado normal despues de que cierra la ventana de captura libre (6-ene).
-- Si Alex decide otra fecha, es UNA sola linea para ajustar (la de
-- v_fecha_activacion_bloqueo aqui abajo), nomas pideme el cambio.
--
-- Mientras tanto NADIE se bloquea por no tener objetivo capturado, pero la
-- pantalla de captura y el resto de la app (incentivo acumulado, etc.)
-- siguen funcionando igual -- esto solo apaga el bloqueo, no esconde nada.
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
  -- Ventana real: viernes desde las 16:00, O sabado antes de las 12:00.
  v_ventana boolean := (v_dow = 5 and v_hora >= 16) or (v_dow = 6 and v_hora < 12);
  -- Mientras es viernes despues de las 4pm, ya se habla de la semana que
  -- ARRANCA MANANA (sabado) -- igual que proponer_objetivo_semanal. El resto
  -- del tiempo (incluido el sabado dentro de su propia ventana), es la
  -- semana que ya esta en curso hoy.
  v_semana date := case
    when v_dow = 5 and v_hora >= 16 then public.semana_inicio_de(v_hoy) + 7
    else public.semana_inicio_de(v_hoy)
  end;
  -- PAUSADO durante la captura libre de temporada (etapa18). Placeholder
  -- hasta que Alex confirme la fecha real -- ver nota arriba.
  v_fecha_activacion_bloqueo constant date := '2027-01-09';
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
