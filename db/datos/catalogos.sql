-- =====================================================================
-- Scout — catálogos iniciales: valores, ciudades y carreras.
--
-- Se puede correr las veces que sea: lo que ya existe no se repite
-- (ON CONFLICT DO NOTHING). No borra ni cambia nada.
--   · valores: los 8 de «Valores de tu empresa» (comentario de schema.sql);
--   · ciudades: las 32 capitales de los estados y 20 ciudades grandes que no
--     son capital (por población de su municipio, censo 2020, aproximado);
--   · carreras: 40 licenciaturas comunes en México.
-- =====================================================================
BEGIN;

INSERT INTO valor (nombre) VALUES
  ('Aprendizaje continuo'),
  ('Transparencia'),
  ('Impacto social'),
  ('Innovación'),
  ('Diversidad'),
  ('Colaboración'),
  ('Excelencia'),
  ('Autonomía')
ON CONFLICT DO NOTHING;

INSERT INTO ciudad (nombre, estado) VALUES
  -- Capitales de los 32 estados
  ('Aguascalientes', 'Aguascalientes'),
  ('Mexicali', 'Baja California'),
  ('La Paz', 'Baja California Sur'),
  ('Campeche', 'Campeche'),
  ('Tuxtla Gutiérrez', 'Chiapas'),
  ('Chihuahua', 'Chihuahua'),
  ('Ciudad de México', 'Ciudad de México'),
  ('Saltillo', 'Coahuila'),
  ('Colima', 'Colima'),
  ('Durango', 'Durango'),
  ('Toluca', 'Estado de México'),
  ('Guanajuato', 'Guanajuato'),
  ('Chilpancingo', 'Guerrero'),
  ('Pachuca', 'Hidalgo'),
  ('Guadalajara', 'Jalisco'),
  ('Morelia', 'Michoacán'),
  ('Cuernavaca', 'Morelos'),
  ('Tepic', 'Nayarit'),
  ('Monterrey', 'Nuevo León'),
  ('Oaxaca', 'Oaxaca'),
  ('Puebla', 'Puebla'),
  ('Querétaro', 'Querétaro'),
  ('Chetumal', 'Quintana Roo'),
  ('San Luis Potosí', 'San Luis Potosí'),
  ('Culiacán', 'Sinaloa'),
  ('Hermosillo', 'Sonora'),
  ('Villahermosa', 'Tabasco'),
  ('Ciudad Victoria', 'Tamaulipas'),
  ('Tlaxcala', 'Tlaxcala'),
  ('Xalapa', 'Veracruz'),
  ('Mérida', 'Yucatán'),
  ('Zacatecas', 'Zacatecas'),
  -- 20 ciudades grandes que no son capital
  ('Tijuana', 'Baja California'),
  ('León', 'Guanajuato'),
  ('Ecatepec de Morelos', 'Estado de México'),
  ('Ciudad Juárez', 'Chihuahua'),
  ('Zapopan', 'Jalisco'),
  ('Nezahualcóyotl', 'Estado de México'),
  ('Cancún', 'Quintana Roo'),
  ('Naucalpan de Juárez', 'Estado de México'),
  ('Acapulco', 'Guerrero'),
  ('Tlajomulco de Zúñiga', 'Jalisco'),
  ('Torreón', 'Coahuila'),
  ('Chimalhuacán', 'Estado de México'),
  ('Reynosa', 'Tamaulipas'),
  ('Tlaquepaque', 'Jalisco'),
  ('Tlalnepantla de Baz', 'Estado de México'),
  ('Apodaca', 'Nuevo León'),
  ('Guadalupe', 'Nuevo León'),
  ('Irapuato', 'Guanajuato'),
  ('Tonalá', 'Jalisco'),
  ('Cuautitlán Izcalli', 'Estado de México')
ON CONFLICT DO NOTHING;

INSERT INTO carrera (nombre) VALUES
  ('Actuaría'),
  ('Administración'),
  ('Administración Pública'),
  ('Arquitectura'),
  ('Biología'),
  ('Ciencia de Datos'),
  ('Ciencia Política'),
  ('Ciencias de la Comunicación'),
  ('Contaduría'),
  ('Derecho'),
  ('Diseño'),
  ('Diseño Gráfico'),
  ('Economía'),
  ('Enfermería'),
  ('Finanzas'),
  ('Física'),
  ('Ingeniería Ambiental'),
  ('Ingeniería Biomédica'),
  ('Ingeniería Civil'),
  ('Ingeniería de Software'),
  ('Ingeniería Eléctrica'),
  ('Ingeniería Electrónica'),
  ('Ingeniería en Computación'),
  ('Ingeniería en Sistemas Computacionales'),
  ('Ingeniería en Telecomunicaciones'),
  ('Ingeniería Industrial'),
  ('Ingeniería Mecánica'),
  ('Ingeniería Mecatrónica'),
  ('Ingeniería Química'),
  ('Matemáticas'),
  ('Matemáticas Aplicadas'),
  ('Medicina'),
  ('Mercadotecnia'),
  ('Negocios Internacionales'),
  ('Pedagogía'),
  ('Psicología'),
  ('Química'),
  ('Relaciones Internacionales'),
  ('Sociología'),
  ('Turismo')
ON CONFLICT DO NOTHING;

COMMIT;
