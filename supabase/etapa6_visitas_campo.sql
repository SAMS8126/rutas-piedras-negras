-- GEORECON 2.0 - Etapa 6: Captura de productividad en campo (Reporte de Visita)
-- Digitaliza el formato "REPORTE DE VISITA" que se llenaba a mano.
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

create table if not exists public.visitas_campo (
  id uuid primary key default gen_random_uuid(),
  asignacion_id uuid references public.asignaciones_diarias(id),
  numero_empleado text not null,
  fecha date not null,
  colonia text,
  folio text,

  tipo_lugar text not null check (tipo_lugar in ('NEGOCIO', 'HOGAR', 'MODULO')),

  -- A. Negocio
  negocio_nombre text,
  negocio_telefono text,
  negocio_calle text,
  negocio_cp text,

  -- B. Hogar
  hogar_calle text,
  hogar_cp text,
  hogar_telefono text,

  -- C. Modulo (empresa o publico)
  modulo_nombre_empresa text,
  modulo_cp text,

  -- Labor de venta
  estatus_visita text not null check (estatus_visita in ('V', 'RC', 'CP', 'SS', 'ND', 'NI')),
  numero_membresia text,              -- aplica si V (Vendida) o SS (Ya es Socio)
  fecha_cita_programada date,         -- aplica si CP (Cita Programada)

  -- Datos del prospecto (aplica si CP o NI)
  prospecto_nombre text,
  prospecto_telefono text,
  prospecto_celular text,
  prospecto_correo text,

  -- Si NI (No Interesado)
  razon_no_afiliacion text check (
    razon_no_afiliacion is null or razon_no_afiliacion in (
      'UBICACION_CLUB', 'PRECIOS', 'PRESENTACION_PRODUCTOS', 'CALIDAD_PRODUCTOS',
      'PROMOCIONES', 'SERVICIO_CLIENTE', 'YA_SOCIO_COMPETENCIA', 'ANTES_ERA_SOCIO'
    )
  ),
  probabilidad_afiliacion text check (probabilidad_afiliacion is null or probabilidad_afiliacion in ('ALTA', 'MEDIA', 'BAJA')),

  comentarios text,

  -- Ubicacion de la visita (mismo patron que reportes_gps)
  latitud numeric,
  longitud numeric,
  precision_metros numeric,

  creado_en timestamptz not null default now()
);

create index if not exists idx_visitas_campo_fecha on public.visitas_campo (fecha);
create index if not exists idx_visitas_campo_empleado on public.visitas_campo (numero_empleado);

alter table public.visitas_campo enable row level security;

-- Solo el admin puede CONSULTAR las visitas (igual que reportes_gps). Los
-- inserts del asociado entran por la funcion de abajo, no directo a la tabla.
create policy "visitas_campo_admin_select" on public.visitas_campo
  for select using (public.is_admin());

-- Funcion para que el asociado registre su visita SIN login, igual que
-- reportar_ubicacion -- valida que la asignacion exista y sea de hoy antes
-- de aceptar el registro.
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
  v_existe boolean;
  v_nuevo_id uuid;
begin
  select exists(
    select 1 from public.asignaciones_diarias
    where id = p_asignacion_id
      and numero_empleado = p_numero_empleado
      and fecha = (now() at time zone 'America/Matamoros')::date
      and not eliminada
  ) into v_existe;

  if not v_existe then
    raise exception 'Esa asignacion no existe, no es de hoy, o no corresponde a ese numero de empleado';
  end if;

  insert into public.visitas_campo (
    asignacion_id, numero_empleado, fecha, colonia, folio, tipo_lugar,
    negocio_nombre, negocio_telefono, negocio_calle, negocio_cp,
    hogar_calle, hogar_cp, hogar_telefono,
    modulo_nombre_empresa, modulo_cp,
    estatus_visita, numero_membresia, fecha_cita_programada,
    prospecto_nombre, prospecto_telefono, prospecto_celular, prospecto_correo,
    razon_no_afiliacion, probabilidad_afiliacion, comentarios,
    latitud, longitud, precision_metros
  ) values (
    p_asignacion_id, p_numero_empleado, (now() at time zone 'America/Matamoros')::date, p_colonia, p_folio, p_tipo_lugar,
    p_negocio_nombre, p_negocio_telefono, p_negocio_calle, p_negocio_cp,
    p_hogar_calle, p_hogar_cp, p_hogar_telefono,
    p_modulo_nombre_empresa, p_modulo_cp,
    p_estatus_visita, p_numero_membresia, p_fecha_cita_programada,
    p_prospecto_nombre, p_prospecto_telefono, p_prospecto_celular, p_prospecto_correo,
    p_razon_no_afiliacion, p_probabilidad_afiliacion, p_comentarios,
    p_lat, p_lon, p_precision
  )
  returning id into v_nuevo_id;

  return v_nuevo_id;
end;
$$;

revoke all on function public.registrar_visita_campo from public;
grant execute on function public.registrar_visita_campo to anon;

notify pgrst, 'reload schema';
