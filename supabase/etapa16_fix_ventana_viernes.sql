-- GEORECON 2.0 - Etapa 16: FIX URGENTE -- la ventana de captura del viernes
-- 4pm nunca se activaba.
--
-- Bug encontrado por Alex (2026-12-18, viernes a las 4pm en punto -- justo el
-- dia que importa, porque el bloqueo real se activa manana 19-dic): la
-- funcion proponer_objetivo_semanal() SI permite guardar el objetivo el
-- viernes desde las 16:00 (para la semana que arranca el sabado siguiente),
-- pero estado_objetivo_actual() -- la que le dice al front si debe MOSTRAR
-- la pantalla de captura -- solo revisaba "es sabado antes de las 12pm".
-- Nunca revisaba el viernes. Resultado: el asociado nunca veia la opcion de
-- capturar su objetivo el viernes, aunque el boton de guardar si hubiera
-- funcionado si alguien le hubiera atinado a la pantalla por otro lado.
--
-- Ademas de arreglar la ventana, hay que mover "v_semana" a la semana que
-- ARRANCA MANANA mientras estamos en la ventana del viernes -- si no, el
-- front sigue preguntando por el estatus de la semana que ya casi termina
-- (que normalmente ya esta APROBADA de la semana pasada) en vez de la
-- semana nueva que todavia no tiene nada capturado. Mismo critero que ya
-- usa proponer_objetivo_semanal (etapa12), aqui nomas se estaba usando
-- diferente sin querer.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run
-- (URGENTE: correr HOY mismo, antes de que cierre la ventana del viernes-sabado)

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
  -- Periodo de gracia (etapa12c), sigue igual: el bloqueo real no aplica
  -- antes de la semana que arranca el 19-dic-2026.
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
