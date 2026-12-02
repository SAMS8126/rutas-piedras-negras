-- GEORECON 2.0 - Etapa 6: Captura de productividad en campo (Reporte de Visita)
-- Digitaliza el formato "REPORTE DE VISITA" que se llenaba a mano.
-- Incluye bloqueo si esta fuera de ruta (salvo "Captura Extraordinaria").
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run
-- (Reemplaza por completo al script anterior de Etapa 6 -- si ya lo habias
--  corrido no hay problema, este vuelve a crear/actualizar todo igual)

-- 0) Funcion COMPARTIDA para evaluar una ubicacion contra una ruta -- la usan
--    tanto reportar_ubicacion (Etapa 4) como registrar_visita_campo (abajo),
--    para no duplicar el margen de tolerancia en dos lugares distintos.
create or replace function public.evaluar_ubicacion(
  p_ruta_id text,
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
  v_geom geography;
  v_punto geography;
  v_distancia numeric;
  v_estado text;
  v_margen constant numeric := 150;               -- metros
  v_umbral_precision_mala constant numeric := 100; -- metros
begin
  select geom into v_geom from public.rutas_catalogo where ruta_id = p_ruta_id;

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

  return query select v_estado, v_distancia;
end;
$$;

revoke all on function public.evaluar_ubicacion from public;
grant execute on function public.evaluar_ubicacion to anon;

-- 1) reportar_ubicacion (Etapa 4) actualizado para usar la funcion compartida
--    de arriba -- el comportamiento es identico al de antes, solo cambia como
--    esta escrito por dentro.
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
  v_estado text;
  v_distancia numeric;
begin
  select ruta_id into v_ruta_id
  from public.asignaciones_diarias
  where id = p_asignacion_id
    and fecha = (now() at time zone 'America/Matamoros')::date
    and not eliminada;

  if v_ruta_id is null then
    raise exception 'Esa asignacion no existe o no es de hoy';
  end if;

  select e.estado, e.distancia_m into v_estado, v_distancia
  from public.evaluar_ubicacion(v_ruta_id, p_lat, p_lon, p_precision) e;

  insert into public.reportes_gps
    (asignacion_id, latitud, longitud, precision_metros, distancia_a_ruta_m, estado)
  values
    (p_asignacion_id, p_lat, p_lon, p_precision, v_distancia, v_estado);

  return query select v_estado, v_distancia;
end;
$$;

revoke all on function public.reportar_ubicacion(uuid, double precision, double precision, double precision) from public;
grant execute on function public.reportar_ubicacion(uuid, double precision, double precision, double precision) to anon;

-- 2) Tabla de visitas de campo
create table if not exists public.visitas_campo (
  id uuid primary key default gen_random_uuid(),
  asignacion_id uuid references public.asignaciones_diarias(id),
  numero_empleado text not null,
  fecha date not null,
  colonia text,
  folio text,

  tipo_lugar text not null check (tipo_lugar in ('NEGOCIO', 'HOGAR', 'MODULO')),

  negocio_nombre text,
  negocio_telefono text,
  negocio_calle text,
  negocio_cp text,

  hogar_calle text,
  hogar_cp text,
  hogar_telefono text,

  modulo_nombre_empresa text,
  modulo_cp text,

  estatus_visita text not null check (estatus_visita in ('V', 'RC', 'CP', 'SS', 'ND', 'NI')),
  numero_membresia text,
  fecha_cita_programada date,

  prospecto_nombre text,
  prospecto_telefono text,
  prospecto_celular text,
  prospecto_correo text,

  razon_no_afiliacion text check (
    razon_no_afiliacion is null or razon_no_afiliacion in (
      'UBICACION_CLUB', 'PRECIOS', 'PRESENTACION_PRODUCTOS', 'CALIDAD_PRODUCTOS',
      'PROMOCIONES', 'SERVICIO_CLIENTE', 'YA_SOCIO_COMPETENCIA', 'ANTES_ERA_SOCIO'
    )
  ),
  probabilidad_afiliacion text check (probabilidad_afiliacion is null or probabilidad_afiliacion in ('ALTA', 'MEDIA', 'BAJA')),

  comentarios text,

  -- Validacion de ubicacion (igual criterio que los reportes GPS de Etapa 4)
  estado_ubicacion text,
  distancia_a_ruta_m numeric,
  es_extraordinaria boolean not null default false,

  latitud numeric,
  longitud numeric,
  precision_metros numeric,

  creado_en timestamptz not null default now()
);

create index if not exists idx_visitas_campo_fecha on public.visitas_campo (fecha);
create index if not exists idx_visitas_campo_empleado on public.visitas_campo (numero_empleado);

alter table public.visitas_campo enable row level security;

create policy "visitas_campo_admin_select" on public.visitas_campo
  for select using (public.is_admin());

-- 3) Funcion para registrar la visita. Bloquea si esta FUERA_DE_RUTA, salvo
--    que se marque como "captura extraordinaria". Si la precision del GPS es
--    mala, NO bloquea (comun estar dentro de una casa/negocio).
create or replace function public.registrar_visita_campo(
  p_asignacion_id uuid,
  p_numero_empleado text,
  p_colonia text,
  p_folio text,
  p_tipo_lugar text,
  p_negocio_nombre text,
  p_negocio_telefono text,
  p_negocio_calle text,
  p_negocio_cp text,
  p_hogar_calle text,
  p_hogar_cp text,
  p_hogar_telefono text,
  p_modulo_nombre_empresa text,
  p_modulo_cp text,
  p_estatus_visita text,
  p_numero_membresia text,
  p_fecha_cita_programada date,
  p_prospecto_nombre text,
  p_prospecto_telefono text,
  p_prospecto_celular text,
  p_prospecto_correo text,
  p_razon_no_afiliacion text,
  p_probabilidad_afiliacion text,
  p_comentarios text,
  p_es_extraordinaria boolean,
  p_lat double precision,
  p_lon double precision,
  p_precision double precision
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_ruta_id text;
  v_estado text;
  v_distancia numeric;
  v_nuevo_id uuid;
begin
  select ruta_id into v_ruta_id
  from public.asignaciones_diarias
  where id = p_asignacion_id
    and numero_empleado = p_numero_empleado
    and fecha = (now() at time zone 'America/Matamoros')::date
    and not eliminada;

  if v_ruta_id is null then
    raise exception 'Esa asignacion no existe, no es de hoy, o no corresponde a ese numero de empleado';
  end if;

  select e.estado, e.distancia_m into v_estado, v_distancia
  from public.evaluar_ubicacion(v_ruta_id, p_lat, p_lon, p_precision) e;

  if v_estado = 'FUERA_DE_RUTA' and not p_es_extraordinaria then
    raise exception 'FUERA_DE_RUTA: estas a % metros de tu ruta asignada. Si esta visita es valida fuera de tu ruta, marca "Captura extraordinaria" para continuar.', round(v_distancia);
  end if;

  insert into public.visitas_campo (
    asignacion_id, numero_empleado, fecha, colonia, folio, tipo_lugar,
    negocio_nombre, negocio_telefono, negocio_calle, negocio_cp,
    hogar_calle, hogar_cp, hogar_telefono,
    modulo_nombre_empresa, modulo_cp,
    estatus_visita, numero_membresia, fecha_cita_programada,
    prospecto_nombre, prospecto_telefono, prospecto_celular, prospecto_correo,
    razon_no_afiliacion, probabilidad_afiliacion, comentarios,
    estado_ubicacion, distancia_a_ruta_m, es_extraordinaria,
    latitud, longitud, precision_metros
  ) values (
    p_asignacion_id, p_numero_empleado, (now() at time zone 'America/Matamoros')::date, p_colonia, p_folio, p_tipo_lugar,
    p_negocio_nombre, p_negocio_telefono, p_negocio_calle, p_negocio_cp,
    p_hogar_calle, p_hogar_cp, p_hogar_telefono,
    p_modulo_nombre_empresa, p_modulo_cp,
    p_estatus_visita, p_numero_membresia, p_fecha_cita_programada,
    p_prospecto_nombre, p_prospecto_telefono, p_prospecto_celular, p_prospecto_correo,
    p_razon_no_afiliacion, p_probabilidad_afiliacion, p_comentarios,
    v_estado, v_distancia, p_es_extraordinaria,
    p_lat, p_lon, p_precision
  )
  returning id into v_nuevo_id;

  return v_nuevo_id;
end;
$$;

revoke all on function public.registrar_visita_campo from public;
grant execute on function public.registrar_visita_campo to anon;

notify pgrst, 'reload schema';
