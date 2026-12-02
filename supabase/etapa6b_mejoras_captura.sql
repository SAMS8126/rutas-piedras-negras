-- GEORECON 2.0 - Etapa 6b: mejoras a la captura de visitas
-- 1) Contador de visitas del dia (para mostrar "visita numero N de 50")
-- 2) Foto de membresia cuando la visita fue Vendida (bucket de Storage)
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) Funcion para contar cuantas visitas lleva hoy un asociado (usada para
--    mostrar el avance hacia la meta de 50, sin exponer la tabla completa
--    de visitas_campo al anon).
create or replace function public.contar_visitas_hoy(p_numero_empleado text)
returns integer
language sql
security definer
set search_path = public, extensions
as $$
  select count(*)::integer
  from public.visitas_campo
  where numero_empleado = p_numero_empleado
    and fecha = (now() at time zone 'America/Matamoros')::date;
$$;

revoke all on function public.contar_visitas_hoy from public;
grant execute on function public.contar_visitas_hoy to anon;

-- 2) Columna para guardar la ruta de la foto de membresia (cuando la visita
--    fue Vendida). Se guarda en un bucket privado, solo el admin la puede ver.
alter table public.visitas_campo add column if not exists foto_membresia_url text;

insert into storage.buckets (id, name, public)
values ('fotos-membresia', 'fotos-membresia', false)
on conflict (id) do nothing;

drop policy if exists "fotos_membresia_insert_anon" on storage.objects;
create policy "fotos_membresia_insert_anon" on storage.objects
  for insert to anon
  with check (bucket_id = 'fotos-membresia');

drop policy if exists "fotos_membresia_select_admin" on storage.objects;
create policy "fotos_membresia_select_admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos-membresia' and public.is_admin());

-- 3) registrar_visita_campo actualizada para recibir la foto de membresia.
--    Primero borramos la version vieja (28 parametros) para que Postgres no
--    la confunda con la nueva (29 parametros, una mas para la foto).
drop function if exists public.registrar_visita_campo(
  uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text,
  date,
  text, text, text, text, text, text, text,
  boolean,
  double precision, double precision, double precision
);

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
  p_precision double precision,
  p_foto_membresia_url text default null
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
    latitud, longitud, precision_metros, foto_membresia_url
  ) values (
    p_asignacion_id, p_numero_empleado, (now() at time zone 'America/Matamoros')::date, p_colonia, p_folio, p_tipo_lugar,
    p_negocio_nombre, p_negocio_telefono, p_negocio_calle, p_negocio_cp,
    p_hogar_calle, p_hogar_cp, p_hogar_telefono,
    p_modulo_nombre_empresa, p_modulo_cp,
    p_estatus_visita, p_numero_membresia, p_fecha_cita_programada,
    p_prospecto_nombre, p_prospecto_telefono, p_prospecto_celular, p_prospecto_correo,
    p_razon_no_afiliacion, p_probabilidad_afiliacion, p_comentarios,
    v_estado, v_distancia, p_es_extraordinaria,
    p_lat, p_lon, p_precision, p_foto_membresia_url
  )
  returning id into v_nuevo_id;

  return v_nuevo_id;
end;
$$;

revoke all on function public.registrar_visita_campo from public;
grant execute on function public.registrar_visita_campo to anon;

notify pgrst, 'reload schema';
