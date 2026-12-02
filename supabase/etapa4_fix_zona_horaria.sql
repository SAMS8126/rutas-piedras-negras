-- GEORECON 2.0 - Fix: zona horaria de Piedras Negras
-- Piedras Negras esta en la franja fronteriza que sigue el horario de EEUU
-- (zona IANA "America/Matamoros"), pero Supabase corre en UTC por default.
-- Sin este ajuste, durante varias horas cada tarde/noche la base de datos
-- ya "cree" que es el dia siguiente, y el asociado ve "no tienes ruta
-- asignada hoy" aunque si la tenga.
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

alter policy "asociado_lee_asignaciones_de_hoy" on public.asignaciones_diarias
  using (fecha = (now() at time zone 'America/Matamoros')::date and not eliminada);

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
  v_margen constant numeric := 150;
  v_umbral_precision_mala constant numeric := 100;
begin
  select ruta_id into v_ruta_id
  from public.asignaciones_diarias
  where id = p_asignacion_id
    and fecha = (now() at time zone 'America/Matamoros')::date
    and not eliminada;

  if v_ruta_id is null then
    raise exception 'Esa asignacion no existe o no es de hoy';
  end if;

  select geom into v_geom from public.rutas_catalogo where ruta_id = v_ruta_id;

  v_punto := ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography;

  if v_geom is not null then
    v_distancia := ST_Distance(v_geom, v_punto);
  else
    v_distancia := null;
  end if;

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

revoke all on function public.reportar_ubicacion(uuid, double precision, double precision, double precision) from public;
grant execute on function public.reportar_ubicacion(uuid, double precision, double precision, double precision) to anon;

-- Empuja a Supabase a refrescar su cache de funciones ahora mismo, en vez de
-- esperar a que lo haga solo.
notify pgrst, 'reload schema';
