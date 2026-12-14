-- GEORECON 2.0 - Etapa 12d: el incentivo se paga por CONTRATO, no por
-- plasticos activos.
--
-- Bug encontrado por Alex (2026-12-14): membresias_vendidas() contaba la
-- membresia principal (titular) Y la complementaria como 2 ventas
-- independientes. Eso esta mal -- la complementaria es del MISMO contrato
-- que la principal, nunca genera incentivo por su cuenta. Solo la membresia
-- principal/titular cuenta para el objetivo y el incentivo.
--
-- Como calcular_resumen_semana, resumen_grupal_semana y
-- desglose_incentivo_diario dependen TODAS de membresias_vendidas(), basta
-- arreglar esta sola funcion para que las 3 queden bien.
--
-- Nota: esto NO borra ni deja de capturar el tipo de la membresia
-- complementaria en visitas_campo -- esa informacion se queda ahi por si
-- se necesita para otros reportes, solo deja de contar para el incentivo.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

create or replace function public.membresias_vendidas(p_numero_empleado text, p_desde date, p_hasta date)
returns table (numero_empleado text, fecha date, tipo_membresia text)
language sql
security definer
set search_path = public
as $$
  select numero_empleado, fecha, tipo_membresia
  from public.visitas_campo
  where estatus_visita = 'V'
    and fecha between p_desde and p_hasta
    and numero_membresia is not null
    and tipo_membresia is not null
    and (p_numero_empleado is null or numero_empleado = p_numero_empleado)
$$;

notify pgrst, 'reload schema';
