-- GEORECON 2.0 - Etapa 10b: agregar "Numero de empleados POTENCIALES"
-- Alex tiene razon: ese dato SI importa -- marca el techo/saturacion de
-- ventas de membresia en esa empresa (cuantos prospectos reales hay ahi,
-- no solo cuantos empleados tiene hoy). Se agrega de vuelta.
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run
-- (No afecta nada de lo que ya capturaron, solo agrega la columna nueva)

-- 1) Columna nueva en la tabla
alter table public.grupos_calificados
  add column if not exists numero_empleados_potenciales integer;

-- 2) Hay que borrar la funcion vieja primero (misma firma exacta con la que
--    se creo en la Etapa 10) porque "CREATE OR REPLACE" con un parametro
--    nuevo crea una funcion aparte (overload) en vez de reemplazarla -- ya
--    nos paso esto mismo en la Etapa 6b, por eso el DROP explicito.
drop function if exists public.registrar_grupo_calificado(
  text, text, text, text, text, text, text, text, text, integer,
  boolean, text, boolean, text, uuid
);

create or replace function public.registrar_grupo_calificado(
  p_nombre_comercial              text,
  p_razon_social                  text,
  p_domicilio                     text,
  p_telefono                      text,
  p_correo_electronico            text,
  p_persona_contacto              text,
  p_puesto_contacto               text,
  p_presidente_dueno              text,
  p_gerente_compras               text,
  p_numero_integrantes            integer,
  p_tiene_membresia_negocio       boolean,
  p_numero_membresia_negocio      text,
  p_es_proveedor_walmart          boolean,
  p_numero_empleado_coordinador   text,
  p_id                            uuid default null,
  p_numero_empleados_potenciales  integer default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_nombre_comercial is null or btrim(p_nombre_comercial) = '' then
    raise exception 'El nombre comercial del grupo calificado es obligatorio';
  end if;

  if p_id is null then
    insert into public.grupos_calificados (
      nombre_comercial, razon_social, domicilio, telefono, correo_electronico,
      persona_contacto, puesto_contacto, presidente_dueno, gerente_compras,
      numero_integrantes, numero_empleados_potenciales,
      tiene_membresia_negocio, numero_membresia_negocio,
      es_proveedor_walmart, numero_empleado_coordinador
    ) values (
      p_nombre_comercial, p_razon_social, p_domicilio, p_telefono, p_correo_electronico,
      p_persona_contacto, p_puesto_contacto, p_presidente_dueno, p_gerente_compras,
      p_numero_integrantes, p_numero_empleados_potenciales,
      p_tiene_membresia_negocio, p_numero_membresia_negocio,
      p_es_proveedor_walmart, p_numero_empleado_coordinador
    )
    returning id into v_id;
  else
    update public.grupos_calificados set
      nombre_comercial = p_nombre_comercial,
      razon_social = p_razon_social,
      domicilio = p_domicilio,
      telefono = p_telefono,
      correo_electronico = p_correo_electronico,
      persona_contacto = p_persona_contacto,
      puesto_contacto = p_puesto_contacto,
      presidente_dueno = p_presidente_dueno,
      gerente_compras = p_gerente_compras,
      numero_integrantes = p_numero_integrantes,
      numero_empleados_potenciales = p_numero_empleados_potenciales,
      tiene_membresia_negocio = p_tiene_membresia_negocio,
      numero_membresia_negocio = p_numero_membresia_negocio,
      es_proveedor_walmart = p_es_proveedor_walmart,
      numero_empleado_coordinador = p_numero_empleado_coordinador,
      actualizado_en = now()
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception 'No se encontro el grupo calificado a actualizar';
    end if;
  end if;

  return v_id;
end;
$$;

revoke all on function public.registrar_grupo_calificado from public;
grant execute on function public.registrar_grupo_calificado to anon;

-- Nota: buscar_grupos_calificados (Etapa 10) NO necesita tocarse -- esta
-- declarada como "returns setof public.grupos_calificados", y Postgres
-- actualiza automaticamente ese tipo de fila cuando se agrega una columna
-- a la tabla con ALTER TABLE. La columna nueva ya sale sola en sus resultados.

notify pgrst, 'reload schema';
