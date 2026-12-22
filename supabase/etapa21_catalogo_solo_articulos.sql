-- GEORECON 2.0 - Etapa 21: catalogo de ARTICULOS (sin marcas).
-- Corre en Supabase Dashboard -> SQL Editor -> pegar todo -> Run
--
-- Contexto: Alex va a capturar las marcas el mismo a mano (para que
-- escriba lo mas parecido posible cada vez, cuidando la consistencia).
-- Esta etapa solo carga los NOMBRES DE ARTICULO investigados en
-- sams.com.mx, para que el datalist de "Articulo" en competencia.html
-- tenga sugerencias desde el dia uno -- sin marca asociada.
--
-- No se borra nada de lo que ya existia (la version chica del catalogo de
-- etapa19 se queda igual, incluidas sus marcas). Esto solo AGREGA articulos
-- nuevos que todavia no estuvieran en la tabla (comparacion sin importar
-- mayusculas/minusculas), para no duplicar "Jalapeno" ni similares.

-- 1) La columna marca ya no puede ser obligatoria: un articulo puede
--    guardarse sin ninguna marca especifica (el codigo de competencia.js
--    ya estaba preparado para esto: si marca viene null, solo registra el
--    articulo y no agrega nada a la lista de marcas sugeridas).
alter table public.catalogo_articulos_marcas alter column marca drop not null;

-- 2) Carga de articulos (marca = null) -- top de categorias confirmadas en
--    el sitio oficial de Sam's Club Mexico, agrupadas por familia.
insert into public.catalogo_articulos_marcas (articulo, marca)
select v.articulo, null
from (values
  -- Abarrotes
  ('Aceite'), ('Azucar'), ('Cafe'), ('Harina'), ('Frijol'), ('Arroz'),
  ('Pasta para sopa'), ('Atun y sardina'), ('Jalapeno'), ('Cereal'),
  ('Avena'), ('Mayonesa/Catsup/Mostaza'), ('Galletas dulces'),
  -- Lacteos y Huevo
  ('Leche'), ('Huevo'), ('Queso'), ('Yogurt'), ('Mantequilla/Margarina'), ('Crema'),
  -- Bebidas
  ('Refrescos'), ('Agua natural'), ('Agua mineral'), ('Jugos y nectares'),
  ('Te embotellado'), ('Bebidas energeticas/isotonicas'), ('Cerveza'),
  -- Bebidas alcoholicas
  ('Vino'), ('Tequila'), ('Whisky'), ('Ron'), ('Vodka'),
  -- Limpieza del hogar
  ('Detergente para ropa'), ('Suavizante de telas'), ('Lavatrastes liquido'),
  ('Detergente lavavajillas (maquina)'), ('Cloro'), ('Desinfectante multiusos'),
  ('Papel higienico'), ('Papel toalla'), ('Servilletas'), ('Bolsas de basura'),
  -- Hogar y desechables
  ('Vasos/platos/cubiertos desechables'), ('Papel aluminio'),
  ('Plastico film adherente'), ('Pilas AA/AAA'),
  -- Cuidado personal
  ('Jabon de manos liquido'), ('Shampoo'), ('Pasta dental'), ('Jabon de bano'),
  ('Desodorante'), ('Protector solar'), ('Enjuague bucal'),
  ('Panuelos faciales desechables'), ('Rastrillos/maquinas de afeitar'),
  ('Toallas femeninas'), ('Vitaminas y suplementos'), ('Analgesicos de venta libre'),
  -- Snacks y dulces
  ('Papas fritas/botanas saladas'), ('Palomitas de maiz'),
  ('Galletas saladas/crackers'), ('Chocolates'), ('Dulces/caramelos'),
  ('Chicles'), ('Cacahuates y frutos secos'), ('Barras de granola/proteina'),
  -- Panaderia y congelados
  ('Pan de caja'), ('Pan dulce/bolleria'), ('Tortillas de maiz'),
  ('Tortillas de harina'), ('Helado'), ('Pizza congelada'),
  ('Nuggets/empanizados congelados'), ('Verduras congeladas'),
  ('Papas a la francesa congeladas'),
  -- Carnes frias y condimentos
  ('Jamon'), ('Salchichas'), ('Tocino'), ('Salami/mortadela'), ('Salsa picante'),
  ('Vinagre'), ('Miel'), ('Mermelada'), ('Consome/caldo en polvo'), ('Gelatina en polvo'),
  -- Mascotas
  ('Croquetas para perro'), ('Croquetas para gato'), ('Arena para gato'),
  ('Premios para mascotas'),
  -- Bebe
  ('Panales'), ('Toallitas humedas'), ('Formula infantil')
) as v(articulo)
where not exists (
  select 1 from public.catalogo_articulos_marcas c
  where lower(c.articulo) = lower(v.articulo)
);

notify pgrst, 'reload schema';
