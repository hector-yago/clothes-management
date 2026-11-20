-- Datos semilla editables desde Administración. Se aplican una sola vez.
INSERT INTO condition(name, rank, usable) VALUES
  ('Nuevo', 1, 1), ('Bueno', 2, 1), ('Usado', 3, 1), ('Desgastado', 4, 1), ('Malo', 5, 0);

INSERT INTO disposal_reason(name, sort) VALUES
  ('Desgaste', 1), ('Talla', 2), ('Regalo', 3), ('Donación', 4), ('Pérdida', 5), ('Otro', 6);

INSERT INTO season(name, sort) VALUES
  ('Primavera', 1), ('Verano', 2), ('Otoño', 3), ('Invierno', 4), ('Todo el año', 5);

INSERT INTO formality(name, rank) VALUES
  ('Deportiva', 1), ('Casual', 2), ('Smart casual', 3), ('Formal', 4);

INSERT INTO color(name, hex, family, is_pattern, sort) VALUES
  ('Negro', '#111111', 'NEUTRAL', 0, 1), ('Blanco', '#ffffff', 'NEUTRAL', 0, 2),
  ('Gris', '#808080', 'NEUTRAL', 0, 3), ('Beige', '#d9c7a3', 'NEUTRAL', 0, 4),
  ('Azul marino', '#1f2a56', 'NEUTRAL', 0, 5), ('Azul vaquero', '#4a6a94', 'NEUTRAL', 0, 6),
  ('Azul', '#2f6fdd', 'COOL', 0, 7), ('Azul claro', '#8fbce8', 'COOL', 0, 8),
  ('Verde', '#2e9d5b', 'COOL', 0, 9), ('Morado', '#7b4bb5', 'COOL', 0, 10),
  ('Caqui', '#6b6b3a', 'EARTH', 0, 11), ('Marrón', '#7a5230', 'EARTH', 0, 12),
  ('Rojo', '#d6453d', 'WARM', 0, 13), ('Burdeos', '#6d1f2f', 'WARM', 0, 14),
  ('Naranja', '#ee8a2b', 'WARM', 0, 15), ('Amarillo', '#f2cf3a', 'WARM', 0, 16),
  ('Mostaza', '#d1a030', 'WARM', 0, 17), ('Rosa', '#f08ab0', 'WARM', 0, 18),
  ('A rayas', '#9aa1ae', NULL, 1, 19), ('A cuadros', '#9aa1ae', NULL, 1, 20),
  ('Estampado', '#9aa1ae', NULL, 1, 21), ('Multicolor', '#9aa1ae', NULL, 1, 22);

INSERT INTO size(size_system, name, sort) VALUES
  ('LETTER','XS',1),('LETTER','S',2),('LETTER','M',3),('LETTER','L',4),('LETTER','XL',5),('LETTER','XXL',6),
  ('NUMERIC_EU','36',1),('NUMERIC_EU','38',2),('NUMERIC_EU','40',3),('NUMERIC_EU','42',4),('NUMERIC_EU','44',5),
  ('NUMERIC_EU','46',6),('NUMERIC_EU','48',7),('NUMERIC_EU','50',8),('NUMERIC_EU','52',9),('NUMERIC_EU','54',10),
  ('SHOE_EU','35',1),('SHOE_EU','36',2),('SHOE_EU','37',3),('SHOE_EU','38',4),('SHOE_EU','39',5),('SHOE_EU','40',6),
  ('SHOE_EU','41',7),('SHOE_EU','42',8),('SHOE_EU','43',9),('SHOE_EU','44',10),('SHOE_EU','45',11),
  ('SHOE_EU','46',12),('SHOE_EU','47',13),('SHOE_EU','48',14),
  ('ONE','Única',1);

INSERT INTO garment_type(name, category, size_system, sort) VALUES
  ('Camiseta','TOP','LETTER',1), ('Camisa','TOP','LETTER',2), ('Jersey','TOP','LETTER',3),
  ('Sudadera','TOP','LETTER',4), ('Vaquero','BOTTOM','NUMERIC_EU',5), ('Pantalón','BOTTOM','NUMERIC_EU',6),
  ('Calcetines','UNDERWEAR','SHOE_EU',7), ('Ropa interior','UNDERWEAR','LETTER',8),
  ('Chaqueta','OUTERWEAR','LETTER',9), ('Zapatos','FOOTWEAR','SHOE_EU',10),
  ('Zapatillas','FOOTWEAR','SHOE_EU',11), ('Sandalias','FOOTWEAR','SHOE_EU',12),
  ('Complemento','ACCESSORY','ONE',13);

INSERT INTO garment_subtype(type_id, name, sort)
SELECT t.id, s.name, s.sort FROM garment_type t JOIN (
  SELECT 'Camiseta' AS type, 'Manga corta' AS name, 1 AS sort UNION ALL SELECT 'Camiseta','Manga larga',2
  UNION ALL SELECT 'Camiseta','Tirantes',3 UNION ALL SELECT 'Camiseta','Cuello redondo',4
  UNION ALL SELECT 'Camiseta','Cuello pico',5 UNION ALL SELECT 'Camiseta','Polo',6
  UNION ALL SELECT 'Camisa','Manga corta',1 UNION ALL SELECT 'Camisa','Manga larga',2
  UNION ALL SELECT 'Jersey','Cuello redondo',1 UNION ALL SELECT 'Jersey','Cuello pico',2
  UNION ALL SELECT 'Jersey','Cuello alto',3 UNION ALL SELECT 'Jersey','Cárdigan',4
  UNION ALL SELECT 'Sudadera','Con capucha',1 UNION ALL SELECT 'Sudadera','Sin capucha',2
  UNION ALL SELECT 'Vaquero','Recto',1 UNION ALL SELECT 'Vaquero','Ajustado',2
  UNION ALL SELECT 'Vaquero','Holgado',3 UNION ALL SELECT 'Vaquero','Corto',4
  UNION ALL SELECT 'Pantalón','Chino',1 UNION ALL SELECT 'Pantalón','De vestir',2
  UNION ALL SELECT 'Pantalón','Deportivo',3 UNION ALL SELECT 'Pantalón','Corto',4
  UNION ALL SELECT 'Calcetines','Cortos',1 UNION ALL SELECT 'Calcetines','Tobilleros',2
  UNION ALL SELECT 'Calcetines','Largos',3 UNION ALL SELECT 'Calcetines','Deportivos',4
  UNION ALL SELECT 'Ropa interior','Calzoncillo',1 UNION ALL SELECT 'Ropa interior','Bóxer',2
  UNION ALL SELECT 'Ropa interior','Camiseta interior',3
  UNION ALL SELECT 'Chaqueta','Cazadora',1 UNION ALL SELECT 'Chaqueta','Abrigo',2
  UNION ALL SELECT 'Chaqueta','Chubasquero',3 UNION ALL SELECT 'Chaqueta','Chaleco',4
  UNION ALL SELECT 'Zapatos','De vestir',1 UNION ALL SELECT 'Zapatos','Mocasín',2 UNION ALL SELECT 'Zapatos','Bota',3
  UNION ALL SELECT 'Zapatillas','Deportivas',1 UNION ALL SELECT 'Zapatillas','Casual',2
  UNION ALL SELECT 'Zapatillas','Running',3
  UNION ALL SELECT 'Sandalias','Chancla',1 UNION ALL SELECT 'Sandalias','Sandalia',2
  UNION ALL SELECT 'Complemento','Cinturón',1 UNION ALL SELECT 'Complemento','Gorra',2
  UNION ALL SELECT 'Complemento','Bufanda',3 UNION ALL SELECT 'Complemento','Guantes',4
) s ON s.type = t.name;
