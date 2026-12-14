-- GEORECON 2.0 - Etapa 12b: fix de "column reference is ambiguous" en 3
-- funciones de incentivos.
--
-- Causa raiz: cuando una funcion plpgsql hace "returns table (semana_inicio
-- date, meta_grupal integer, ...)", esos nombres de columna quedan
-- disponibles como variables dentro de la funcion. Si adentro se hace una
-- consulta a una tabla que TAMBIEN tiene una columna con el mismo nombre sin
-- decir explicitamente de que tabla viene, Postgres no puede decidir a cual
-- te refieres y truena con "column reference ... is ambiguous".
--
-- Arreglo: ponerle alias a CADA tabla/funcion consultada adentro y usar
-- siempre alias.columna en vez del nombre suelto.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) resumen_grupal_semana -- este era el que ya te marcaba el error.
create or replace function public.resumen_grupal_semana(p_semana_inicio date default null)
returns table (semana_inicio date, meta_grupal integer, acumulado_grupal integer, autorizado boolean, porcentaje numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_semana date := coalesce(p_semana_inicio, public.semana_inicio_de((now() at time zone 'America/Matamoros')::date));
  v_meta integer;
  v_autorizado boolean;
  v_acumulado integer;
begin
  select g.meta_grupal, g.autorizado into v_meta, v_autorizado
  from public.metas_grupales_semanales g
  where g.semana_inicio = v_semana;

  select count(*) into v_acumulado
  from public.membresias_vendidas(null, v_semana, v_semana + 6);

  return query select
    v_semana,
    v_meta,
    coalesce(v_acumulado, 0),
    coalesce(v_autorizado, false),
    case when v_meta is null or v_meta = 0 then 0 else round((coalesce(v_acumulado, 0)::numeric / v_meta) * 100, 1) end;
end;
$$;

-- 2) estado_objetivo_actual -- este NO habia tronado todavia pero se usa en
--    CADA busqueda de ruta del asociado (verificarObjetivoYContinuar), asi
--    que era prioritario arreglarlo antes de que alguien lo topara en campo.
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
    ((v_obj.estatus is null or v_obj.estatus = 'RECHAZADO') and not v_ventana),
    coalesce(v_obj.vista_asociado, true);
end;
$$;

-- 3) desglose_incentivo_diario -- tenia el mismo riesgo en el subquery que
--    agrupa por "fecha" (nombre de columna de salida de esta funcion).
create or replace function public.desglose_incentivo_diario(p_numero_empleado text, p_semana_inicio date)
returns table (fecha date, club_vendidas integer, plus_vendidas integer, incentivo_dia numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tarifa_club numeric;
  v_tarifa_plus numeric;
begin
  select r.tarifa_club, r.tarifa_plus into v_tarifa_club, v_tarifa_plus
  from public.calcular_resumen_semana(p_numero_empleado, p_semana_inicio) r;

  return query
  select
    d::date as fecha,
    coalesce(c.club, 0)::integer,
    coalesce(c.plus, 0)::integer,
    coalesce(c.club, 0) * v_tarifa_club + coalesce(c.plus, 0) * v_tarifa_plus
  from generate_series(p_semana_inicio, p_semana_inicio + 6, interval '1 day') d
  left join (
    select m.fecha,
      count(*) filter (where m.tipo_membresia = 'CLUB') as club,
      count(*) filter (where m.tipo_membresia = 'PLUS') as plus
    from public.membresias_vendidas(p_numero_empleado, p_semana_inicio, p_semana_inicio + 6) m
    group by m.fecha
  ) c on c.fecha = d::date
  order by d;
end;
$$;

-- 4) calcular_resumen_semana -- no estaba roto (ya tenia alias donde hacia
--    falta), pero le agrego el alias que le faltaba por consistencia y para
--    no dejar ningun nombre suelto que pueda tronar si se le agrega una
--    columna a visitas_campo en el futuro.
create or replace function public.calcular_resumen_semana(p_numero_empleado text, p_semana_inicio date)
returns table (
  semana_inicio date,
  total_club integer,
  total_plus integer,
  objetivo_personal integer,
  personal_cumplido boolean,
  grupal_autorizado boolean,
  grupal_cumplido boolean,
  tarifa_club numeric,
  tarifa_plus numeric,
  incentivo_total numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total_club integer;
  v_total_plus integer;
  v_objetivo integer;
  v_personal_cumplido boolean;
  v_grupal_autorizado boolean;
  v_grupal_cumplido boolean;
  v_tarifa_club numeric;
  v_tarifa_plus numeric;
begin
  select
    count(*) filter (where m.tipo_membresia = 'CLUB'),
    count(*) filter (where m.tipo_membresia = 'PLUS')
  into v_total_club, v_total_plus
  from public.membresias_vendidas(p_numero_empleado, p_semana_inicio, p_semana_inicio + 6) m;

  select o.objetivo_personal into v_objetivo
  from public.objetivos_semanales o
  where o.numero_empleado = p_numero_empleado
    and o.semana_inicio = p_semana_inicio
    and o.estatus = 'APROBADO';

  v_personal_cumplido := v_objetivo is not null
    and (coalesce(v_total_club, 0) + coalesce(v_total_plus, 0)) >= v_objetivo;

  select g.autorizado into v_grupal_autorizado
  from public.metas_grupales_semanales g
  where g.semana_inicio = p_semana_inicio;

  v_grupal_cumplido := coalesce(v_grupal_autorizado, false) and v_personal_cumplido;

  v_tarifa_club := case when v_grupal_cumplido then 50 when v_personal_cumplido then 45 else 30 end;
  v_tarifa_plus := case when v_grupal_cumplido then 100 when v_personal_cumplido then 90 else 60 end;

  return query select
    p_semana_inicio,
    coalesce(v_total_club, 0),
    coalesce(v_total_plus, 0),
    v_objetivo,
    v_personal_cumplido,
    coalesce(v_grupal_autorizado, false),
    v_grupal_cumplido,
    v_tarifa_club,
    v_tarifa_plus,
    (coalesce(v_total_club, 0) * v_tarifa_club + coalesce(v_total_plus, 0) * v_tarifa_plus);
end;
$$;

notify pgrst, 'reload schema';
