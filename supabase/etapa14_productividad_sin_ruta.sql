-- GEORECON 2.0 - Piedras Negras - Etapa 14: registrar visita sin ruta
-- (modulo / operadora)
--
-- Bug reportado por Alex (2026-12-15): al asignar a un asociado una
-- actividad de tipo "modulo" u "operadora" (Etapa 13, sin ruta_id), la
-- pantalla del asociado avisaba correctamente que hoy no tiene ruta de
-- cambaceo, pero no lo dejaba capturar su productividad -- "Registrar
-- visita" solo vivia dentro del flujo de una ruta caminada, Y la funcion
-- de abajo tampoco lo hubiera dejado guardar aunque hubiera llegado ahi
-- (exigia una ruta para medir distancia).
--
-- Este script corrige registrar_visita_campo: cuando la asignacion NO
-- tiene ruta_id (modulo/operadora), ya no exige una ruta ni calcula
-- distancia contra ella (no se puede estar "fuera de ruta" de algo que
-- no existe) -- solo valida que la asignacion exista/sea de hoy/sea de
-- ese empleado, igual que antes, y guarda la visita sin bloquear.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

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
  p_tipo_membresia_complementaria text default null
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
    tipo_membresia, tipo_membresia_complementaria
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
    p_tipo_membresia, p_tipo_membresia_complementaria
  )
  returning id into v_nuevo_id;

  return v_nuevo_id;
end;
$$;

revoke all on function public.registrar_visita_campo from public;
grant execute on function public.registrar_visita_campo to anon;

notify pgrst, 'reload schema';
