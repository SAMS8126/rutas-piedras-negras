-- GEORECON 2.0 - Etapa 24: editar una captura, no solo eliminarla.
--
-- Pedido de Alex (2026-12-29): ademas de borrar, se necesita poder
-- CORREGIR una captura (ej. se les fue mal el numero de membresia, el
-- estatus, o un dato de contacto) sin tener que borrarla y que el
-- asociado la repita desde cero.
--
-- Igual que con el borrado (etapas 20 y 21), son dos caminos distintos:
--   - Admin en /productividad: ya tiene sesion real (auth.users + tabla
--     admins), asi que basta con agregar la politica de UPDATE que faltaba
--     en visitas_campo (solo existian SELECT y DELETE).
--   - Asociado en su panel: no tiene sesion, solo teclea su numero, asi que
--     se usa una funcion SECURITY DEFINER (mismo patron que
--     eliminar_mi_visita_hoy) candadeada a SOLO sus capturas de HOY.
--
-- Deliberadamente NO se puede editar por este camino: el tipo de lugar
-- (Hogar/Negocio/Modulo/Operadora) ni sus datos de direccion, ni las fotos,
-- ni la ubicacion GPS -- si eso esta mal, es mas seguro borrar y volver a
-- capturar que intentar remendarlo a mano. Lo editable es lo que
-- normalmente se les va mal: estatus, membresia(s), colonia, datos del
-- prospecto, fecha de cita, razon/probabilidad y comentarios.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) Admin (/productividad): falta la politica de UPDATE.
create policy "visitas_campo_admin_update" on public.visitas_campo
  for update using (public.is_admin()) with check (public.is_admin());

-- 1b) obtener_mis_visitas_hoy (etapa21) solo traia los campos para LISTAR.
--     Para poder editar hace falta el resto de los campos editables --
--     se reemplaza con la lista completa (drop porque cambia la forma de
--     la tabla de salida, no solo el cuerpo).
drop function if exists public.obtener_mis_visitas_hoy(text);

create function public.obtener_mis_visitas_hoy(p_numero_empleado text)
returns table (
  id uuid,
  creado_en timestamptz,
  tipo_lugar text,
  colonia text,
  negocio_nombre text,
  hogar_calle text,
  modulo_nombre_empresa text,
  operadora_tienda text,
  estatus_visita text,
  tipo_membresia text,
  numero_membresia text,
  tipo_membresia_complementaria text,
  numero_membresia_complementaria text,
  prospecto_nombre text,
  prospecto_celular text,
  prospecto_correo text,
  fecha_cita_programada date,
  razon_no_afiliacion text,
  probabilidad_afiliacion text,
  es_socio_competencia boolean,
  comentarios text
)
language sql
security definer
set search_path = public
as $$
  select
    v.id, v.creado_en, v.tipo_lugar, v.colonia, v.negocio_nombre, v.hogar_calle,
    v.modulo_nombre_empresa, v.operadora_tienda, v.estatus_visita, v.tipo_membresia,
    v.numero_membresia, v.tipo_membresia_complementaria, v.numero_membresia_complementaria,
    v.prospecto_nombre, v.prospecto_celular, v.prospecto_correo, v.fecha_cita_programada,
    v.razon_no_afiliacion, v.probabilidad_afiliacion, v.es_socio_competencia, v.comentarios
  from public.visitas_campo v
  where v.numero_empleado = p_numero_empleado
    and v.fecha = (now() at time zone 'America/Matamoros')::date
  order by v.creado_en desc;
$$;

grant execute on function public.obtener_mis_visitas_hoy(text) to anon;

-- 2) Asociado (su propio panel): editar SOLO sus capturas de hoy.
create or replace function public.actualizar_mi_visita_hoy(
  p_numero_empleado text,
  p_visita_id uuid,
  p_estatus_visita text,
  p_tipo_membresia text,
  p_numero_membresia text,
  p_tipo_membresia_complementaria text,
  p_numero_membresia_complementaria text,
  p_colonia text,
  p_prospecto_nombre text,
  p_prospecto_celular text,
  p_prospecto_correo text,
  p_fecha_cita_programada date,
  p_razon_no_afiliacion text,
  p_probabilidad_afiliacion text,
  p_es_socio_competencia boolean,
  p_comentarios text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.visitas_campo
  set
    estatus_visita = p_estatus_visita,
    tipo_membresia = p_tipo_membresia,
    numero_membresia = p_numero_membresia,
    tipo_membresia_complementaria = p_tipo_membresia_complementaria,
    numero_membresia_complementaria = p_numero_membresia_complementaria,
    colonia = p_colonia,
    prospecto_nombre = p_prospecto_nombre,
    prospecto_celular = p_prospecto_celular,
    prospecto_correo = p_prospecto_correo,
    fecha_cita_programada = p_fecha_cita_programada,
    razon_no_afiliacion = p_razon_no_afiliacion,
    probabilidad_afiliacion = p_probabilidad_afiliacion,
    es_socio_competencia = p_es_socio_competencia,
    comentarios = p_comentarios
  where id = p_visita_id
    and numero_empleado = p_numero_empleado
    and fecha = (now() at time zone 'America/Matamoros')::date;

  if not found then
    raise exception 'No se encontro esa captura, no es de hoy, o no te pertenece.';
  end if;
end;
$$;

grant execute on function public.actualizar_mi_visita_hoy(
  text, uuid, text, text, text, text, text, text, text, text, text, date, text, text, boolean, text
) to anon;

notify pgrst, 'reload schema';
