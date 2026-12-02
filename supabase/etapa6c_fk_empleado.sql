-- GEORECON 2.0 - Etapa 6c: conectar visitas_campo con empleados
-- Para poder mostrar el nombre del asociado junto a cada visita en el panel
-- de productividad (antes solo tenian el numero de empleado suelto).
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

alter table public.visitas_campo
  add constraint fk_visitas_campo_empleado
  foreign key (numero_empleado) references public.empleados(numero_empleado);

notify pgrst, 'reload schema';
