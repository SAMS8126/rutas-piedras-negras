-- GEORECON 2.0 - Etapa 26: panel /ingresos (cobro de membresias) +
-- columna de "manada" (grupo) en el roster.
--
-- Pedido de Alex (2026-12-30/31): el asociado en campo ahora tiene que
-- capturar COMO se pago la membresia (Efectivo / BillPocket / Pago en
-- linea), el folio de la remision, y segun el metodo, el ID de
-- transaccion (BillPocket/Pago en linea) o el monto cobrado (Efectivo).
-- Todo eso viaja a un panel nuevo /ingresos (solo administracion/oficina),
-- parecido a /productividad, para que sepan de antemano cuanto dinero
-- tienen que recibir de cada asociado -- agrupado por "manada" (el grupo
-- de trabajo de cada quien, columna J de Roles de plantilla.xlsx) -- y
-- con un boton "Recibido" (mismo patron que "Capturada" de la etapa 25)
-- para ir cuadrando segun va entrando el dinero.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) Columna "manada" en el roster (texto libre: Amarilla/Azul/Naranja/
--    Roja/Turquesa/Verde, o NULL si todavia no se le asigna un grupo).
alter table public.empleados add column if not exists manada text;

-- 1b) Siembra de la manada real, tomada de Roles de plantilla.xlsx
--     (columna B = ID de usuario/empleado, columna J = Manada) el
--     2026-12-31. Si el numero de empleado no existe todavia en
--     "empleados", el UPDATE simplemente no afecta ninguna fila (no
--     truena) -- se puede volver a correr cuando cambie el roster.
update public.empleados as e
set manada = datos.manada
from (values
  ('9138791', 'Amarilla'),
  ('9138694', 'Amarilla'),
  ('9138890', 'Amarilla'),
  ('9139118', 'Amarilla'),
  ('9139155', 'Amarilla'),
  ('9138738', 'Azul'),
  ('9138678', 'Azul'),
  ('9138886', 'Azul'),
  ('9139045', 'Azul'),
  ('9139128', 'Azul'),
  ('9138952', 'Naranja'),
  ('9138737', 'Naranja'),
  ('9139015', 'Naranja'),
  ('9139121', 'Naranja'),
  ('9139231', 'Naranja'),
  ('9139119', 'Roja'),
  ('9138773', 'Roja'),
  ('9139042', 'Roja'),
  ('9139125', 'Roja'),
  ('9138675', 'Turquesa'),
  ('9034110', 'Turquesa'),
  ('9138883', 'Turquesa'),
  ('9139044', 'Turquesa'),
  ('9139126', 'Turquesa'),
  ('9138767', 'Verde'),
  ('9138682', 'Verde'),
  ('9138888', 'Verde'),
  ('9139115', 'Verde'),
  ('9139145', 'Verde')
) as datos(numero_empleado, manada)
where e.numero_empleado = datos.numero_empleado;

-- 2) Datos de cobro en visitas_campo (solo aplica a estatus = V).
alter table public.visitas_campo
  add column if not exists tipo_pago text,
  add column if not exists folio_remision text,
  add column if not exists foto_folio_remision_url text,
  add column if not exists id_transaccion text,
  add column if not exists foto_id_transaccion_url text,
  add column if not exists monto_efectivo numeric(10,2),
  add column if not exists recibido_ingresos boolean not null default false,
  add column if not exists recibido_ingresos_en timestamptz;

alter table public.visitas_campo drop constraint if exists visitas_campo_tipo_pago_check;
alter table public.visitas_campo
  add constraint visitas_campo_tipo_pago_check
  check (tipo_pago is null or tipo_pago in ('EFECTIVO', 'BILLPOCKET', 'PAGO_EN_LINEA'));

-- 3) Bucket de fotos para folio de remision / ID de transaccion (mismo
--    patron que fotos-ine: privado, el asociado solo puede subir, solo el
--    admin puede ver).
insert into storage.buckets (id, name, public)
values ('fotos-ingresos', 'fotos-ingresos', false)
on conflict (id) do nothing;

drop policy if exists "fotos_ingresos_insert_anon" on storage.objects;
create policy "fotos_ingresos_insert_anon" on storage.objects
  for insert to anon
  with check (bucket_id = 'fotos-ingresos');

drop policy if exists "fotos_ingresos_select_admin" on storage.objects;
create policy "fotos_ingresos_select_admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos-ingresos' and public.is_admin());

-- 4) registrar_visita_campo: se agregan los 6 parametros de cobro al
--    final (todos opcionales, con default null, para no romper nada que
--    ya este corriendo). Se borra la firma vieja (41 parametros) porque
--    Postgres no sabe cual usar si deja las dos firmas con nombres
--    identicos pero distinta cantidad de parametros obligatorios.
drop function if exists public.registrar_visita_campo(
  uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text,
  date,
  text, text, text, text, text, text, text,
  boolean,
  double precision, double precision, double precision,
  text, boolean, text, text, text, text, text, text, text, text, text, text, text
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
  p_foto_membresia_url text default null,
  p_es_socio_competencia boolean default false,
  p_foto_ine_frente_url text default null,
  p_foto_ine_reverso_url text default null,
  p_operadora_tienda text default null,
  p_numero_membresia_complementaria text default null,
  p_foto_membresia_complementaria_url text default null,
  p_foto_ine2_frente_url text default null,
  p_foto_ine2_reverso_url text default null,
  p_ine_manual text default null,
  p_ine2_manual text default null,
  p_tipo_membresia text default null,
  p_tipo_membresia_complementaria text default null,
  p_tipo_pago text default null,
  p_folio_remision text default null,
  p_foto_folio_remision_url text default null,
  p_id_transaccion text default null,
  p_foto_id_transaccion_url text default null,
  p_monto_efectivo numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_ruta_id text;
  v_asignacion_valida boolean;
  v_estado text;
  v_distancia numeric;
  v_nuevo_id uuid;
begin
  select true, ruta_id into v_asignacion_valida, v_ruta_id
  from public.asignaciones_diarias
  where id = p_asignacion_id
    and numero_empleado = p_numero_empleado
    and fecha = (now() at time zone 'America/Matamoros')::date
    and not eliminada;

  if v_asignacion_valida is null then
    raise exception 'Esa asignacion no existe, no es de hoy, o no corresponde a ese numero de empleado';
  end if;

  if v_ruta_id is not null then
    select e.estado, e.distancia_m into v_estado, v_distancia
    from public.evaluar_ubicacion(v_ruta_id, p_lat, p_lon, p_precision) e;

    if v_estado = 'FUERA_DE_RUTA' and not p_es_extraordinaria then
      raise exception 'FUERA_DE_RUTA: estas a % metros de tu ruta asignada. Si esta visita es valida fuera de tu ruta, marca "Captura extraordinaria" para continuar.', round(v_distancia);
    end if;
  else
    -- Modulo/operadora: no hay ruta contra la cual medir distancia, no se
    -- puede estar "fuera de ruta" de algo que no existe.
    v_estado := 'SIN_RUTA_ASIGNADA';
    v_distancia := null;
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
    latitud, longitud, precision_metros, foto_membresia_url,
    es_socio_competencia, foto_ine_frente_url, foto_ine_reverso_url, operadora_tienda,
    numero_membresia_complementaria, foto_membresia_complementaria_url,
    foto_ine2_frente_url, foto_ine2_reverso_url, ine_manual, ine2_manual,
    tipo_membresia, tipo_membresia_complementaria,
    tipo_pago, folio_remision, foto_folio_remision_url,
    id_transaccion, foto_id_transaccion_url, monto_efectivo
  ) values (
    p_asignacion_id, p_numero_empleado, (now() at time zone 'America/Matamoros')::date, p_colonia, p_folio, p_tipo_lugar,
    p_negocio_nombre, p_negocio_telefono, p_negocio_calle, p_negocio_cp,
    p_hogar_calle, p_hogar_cp, p_hogar_telefono,
    p_modulo_nombre_empresa, p_modulo_cp,
    p_estatus_visita, p_numero_membresia, p_fecha_cita_programada,
    p_prospecto_nombre, p_prospecto_telefono, p_prospecto_celular, p_prospecto_correo,
    p_razon_no_afiliacion, p_probabilidad_afiliacion, p_comentarios,
    v_estado, v_distancia, p_es_extraordinaria,
    p_lat, p_lon, p_precision, p_foto_membresia_url,
    p_es_socio_competencia, p_foto_ine_frente_url, p_foto_ine_reverso_url, p_operadora_tienda,
    p_numero_membresia_complementaria, p_foto_membresia_complementaria_url,
    p_foto_ine2_frente_url, p_foto_ine2_reverso_url, p_ine_manual, p_ine2_manual,
    p_tipo_membresia, p_tipo_membresia_complementaria,
    p_tipo_pago, p_folio_remision, p_foto_folio_remision_url,
    p_id_transaccion, p_foto_id_transaccion_url, p_monto_efectivo
  )
  returning id into v_nuevo_id;

  return v_nuevo_id;
end;
$$;

revoke all on function public.registrar_visita_campo from public;
grant execute on function public.registrar_visita_campo to anon;

-- No hace falta tocar RLS para el boton "Recibido" del panel /ingresos:
-- la politica "visitas_campo_admin_update" (etapa 24) ya permite a
-- cualquier admin actualizar cualquier columna de visitas_campo.

notify pgrst, 'reload schema';
