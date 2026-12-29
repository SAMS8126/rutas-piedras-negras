-- GEORECON 2.0 - Etapa 18: captura libre de temporada (sin candado de ruta).
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run
--
-- Pedido de Alex (2026-12-18): del 18-dic-2026 al 6-ene-2027 (Dia de Reyes)
-- no se va a estar asignando ruta de cambaceo formal -- los asociados deben
-- poder entrar a su panel y capturar citas/ventas libremente, sin el
-- candado de "no tienes ruta asignada hoy" ni el bloqueo de GPS fuera de
-- ruta. Esas ventas se recogen/procesan oficialmente el lunes 4-ene-2027.
--
-- Como lo resolvemos SIN tocar el codigo de seguridad de cambaceo (ese
-- candado -- "debes tener una asignacion de hoy, y si es cambaceo debes
-- estar dentro del polígono de tu ruta" -- es intencional y se queda igual
-- el resto del año): le damos a CADA empleado activo una asignacion de tipo
-- 'modulo' (el mismo tipo que ya usa la etapa14 para capturar sin ruta ni
-- GPS) para cada dia de la ventana, con un lugar_nombre bien identificable.
-- Esto NO requiere tocar ni una linea de asociado.js/visita.js/admin.js --
-- es 100% el camino de modulo/operadora que ya existe y ya esta probado.
--
-- Es seguro volver a correr este script las veces que haga falta (si se da
-- de alta un empleado nuevo a media ventana, por ejemplo): el "where not
-- exists" evita duplicar filas.
--
-- Para DESHACER esto (si hace falta cancelar antes de tiempo), correr:
--   delete from public.asignaciones_diarias
--   where tipo_asignacion = 'modulo'
--     and lugar_nombre = 'Captura libre (temporada, se recoge el lunes 4-ene-2027)';

insert into public.asignaciones_diarias (fecha, numero_empleado, tipo_asignacion, lugar_nombre)
select
  dia::date,
  e.numero_empleado,
  'modulo',
  'Captura libre (temporada, se recoge el lunes 4-ene-2027)'
from public.empleados e
cross join generate_series(
  (now() at time zone 'America/Matamoros')::date,
  '2027-01-06'::date,
  interval '1 day'
) as dia
where e.activo = true
  and not exists (
    select 1
    from public.asignaciones_diarias a
    where a.fecha = dia::date
      and a.numero_empleado = e.numero_empleado
      and a.tipo_asignacion = 'modulo'
      and a.lugar_nombre = 'Captura libre (temporada, se recoge el lunes 4-ene-2027)'
  );

notify pgrst, 'reload schema';
