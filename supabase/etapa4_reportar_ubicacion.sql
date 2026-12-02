-- GEORECON 2.0 - Etapa 4: reporte de ubicacion GPS + validacion de distancia
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run
-- (Correr DESPUES de haber importado rutas_geometria.sql, si no, la distancia
--  siempre va a salir "sin calcular" porque la columna geom estaria vacia)

create or replace function public.reportar_ubicacion(
  p_asignacion_id uuid,
  p_lat double precision,
  p_lon double precision,
  p_precision double precision
)
returns table (estado text, distancia_m numeric)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_ruta_id text;
  v_geom geography;
  v_punto geography;
  v_distancia numeric;
  v_estado text;
  -- Margen de tolerancia y umbral de precision GPS: numeros fijos aqui mismo.
  -- Si algun dia se necesitan ajustar, es cambiar estas 2 lineas y volver a
  -- correr este archivo -- no hace falta tocar ninguna tabla.
  v_margen constant numeric := 150;               -- metros
  v_umbral_precision_mala constant numeric := 100; -- metros
begin
  -- Solo se acepta un reporte si la asignacion existe, es de HOY, y no esta
  -- eliminada -- evita reportes "huerfanos" o fabricados contra ids al azar.
  select ruta_id into v_ruta_id
  from public.asignaciones_diarias
  where id = p_asignacion_id
    and fecha = current_date
    and not eliminada;

  if v_ruta_id is null then
    raise exception 'Esa asignacion no existe o no es de hoy';
  end if;

  select geom into v_geom from public.rutas_catalogo where ruta_id = v_ruta_id;

  v_punto := ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography;

  if v_geom is not null then
    v_distancia := ST_Distance(v_geom, v_punto);
  else
    v_distancia := null; -- no hay geometria importada todavia para esta ruta
  end if;

  -- Si el GPS del celular no es confiable, NO se declara "fuera de ruta" --
  -- se marca aparte como precision insuficiente (regla explicita del proyecto).
  if p_precision is null or p_precision > v_umbral_precision_mala then
    v_estado := 'PRECISION_INSUFICIENTE';
  elsif v_distancia is null then
    v_estado := 'PRECISION_INSUFICIENTE';
  elsif v_distancia <= v_margen then
    v_estado := 'EN_RUTA';
  else
    v_estado := 'FUERA_DE_RUTA';
  end if;

  insert into public.reportes_gps
    (asignacion_id, latitud, longitud, precision_metros, distancia_a_ruta_m, estado)
  values
    (p_asignacion_id, p_lat, p_lon, p_precision, v_distancia, v_estado);

  return query select v_estado, v_distancia;
end;
$$;

-- Nadie puede llamar esta funcion por defecto; se abre solo para el publico
-- (anon) porque el asociado reporta SIN login -- la funcion ya trae sus
-- propias validaciones adentro, no es un hueco abierto.
revoke all on function public.reportar_ubicacion(uuid, double precision, double precision, double precision) from public;
grant execute on function public.reportar_ubicacion(uuid, double precision, double precision, double precision) to anon;
