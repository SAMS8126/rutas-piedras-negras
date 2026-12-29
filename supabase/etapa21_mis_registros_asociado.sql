-- GEORECON 2.0 - Etapa 21: "Ver mis registros de hoy" + eliminar captura,
-- tambien desde el panel del asociado (no solo desde /productividad).
--
-- Pedido de Alex (2026-12-29): varios asociados se equivocan al capturar y
-- quieren poder corregirlo ellos mismos sin tener que avisarle al admin.
--
-- Diferencia importante con el boton de /productividad (etapa20): el
-- asociado NO inicia sesion con usuario/password (solo teclea su numero de
-- empleado), asi que no hay forma segura de darle una politica de RLS
-- directa sobre visitas_campo -- cualquiera con la anon key podria leer o
-- borrar visitas de otros numeros de empleado. En vez de eso, igual que
-- registrar_visita_campo, se usan funciones SECURITY DEFINER que reciben
-- el numero de empleado como parametro y hacen ellas mismas la validacion.
--
-- Candado de seguridad clave: SOLO se pueden ver/borrar capturas de HOY.
-- Las de dias anteriores ya pudieron haberse revisado en supervision o
-- contado para incentivos -- si el asociado necesita corregir algo de un
-- dia pasado, debe pedirselo al administrador en /productividad (etapa20).
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

create or replace function public.obtener_mis_visitas_hoy(p_numero_empleado text)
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
  numero_membresia text,
  prospecto_nombre text,
  comentarios text
)
language sql
security definer
set search_path = public
as $$
  select
    v.id, v.creado_en, v.tipo_lugar, v.colonia, v.negocio_nombre, v.hogar_calle,
    v.modulo_nombre_empresa, v.operadora_tienda, v.estatus_visita, v.numero_membresia,
    v.prospecto_nombre, v.comentarios
  from public.visitas_campo v
  where v.numero_empleado = p_numero_empleado
    and v.fecha = (now() at time zone 'America/Matamoros')::date
  order by v.creado_en desc;
$$;

create or replace function public.eliminar_mi_visita_hoy(p_numero_empleado text, p_visita_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.visitas_campo
  where id = p_visita_id
    and numero_empleado = p_numero_empleado
    and fecha = (now() at time zone 'America/Matamoros')::date;

  if not found then
    raise exception 'No se encontro esa captura, no es de hoy, o no te pertenece.';
  end if;
end;
$$;

grant execute on function public.obtener_mis_visitas_hoy(text) to anon;
grant execute on function public.eliminar_mi_visita_hoy(text, uuid) to anon;

notify pgrst, 'reload schema';
