-- Prueba de reglas y vistas con datos de ejemplo. Todo se deshace al final.
-- Correr DESPUÉS de 00_auth_de_prueba.sql y de schema.sql, en una base de prueba.
-- Resultado esperado:
--   · historial: interesado, invitado, aplico, entrevista
--   · las 6 vistas responden; 0 tablas sin seguridad por filas
--   · exactamente 5 errores, en este orden:
--       1. «Un estudiante puede elegir hasta 3 áreas de interés»
--       2. «El reclutador no es de la empresa de esta vacante»
--       3. vacante_check1 (publicar un borrador incompleto)
--       4. postulacion_check3 (aplicar sin CV)
--       5. postulacion_documento_id_fkey (borrar un CV que está en una postulación)
--   · al borrar la cuenta de Supabase del estudiante: 0 postulaciones
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','ana@itam.mx'),
  ('00000000-0000-0000-0000-000000000002','mariana@nopal.mx'),
  ('00000000-0000-0000-0000-000000000003','otro@cenote.mx');
INSERT INTO ciudad(nombre,estado) VALUES ('Ciudad de México','CDMX');
INSERT INTO carrera(nombre) VALUES ('Ciencia de Datos'),('Economía');
INSERT INTO universidad(nombre,siglas) VALUES ('Instituto Tecnológico Autónomo de México','ITAM');
INSERT INTO area_interes(nombre) VALUES ('Finanzas'),('Tecnología'),('Marketing'),('Diseño');
INSERT INTO habilidad(nombre,tipo) VALUES ('Python','tecnica'),('SQL','tecnica'),('pandas','tecnica'),('Power BI','tecnica'),('Excel','tecnica');
INSERT INTO usuario(id,rol,es_mayor_de_edad,acepto_terminos_en) VALUES
  ('00000000-0000-0000-0000-000000000001','estudiante',true,now()),
  ('00000000-0000-0000-0000-000000000002','reclutador',true,now()),
  ('00000000-0000-0000-0000-000000000003','reclutador',true,now());
INSERT INTO estudiante(usuario_id,nombre_completo,carrera_id,universidad_id,semestre,promedio)
  VALUES ('00000000-0000-0000-0000-000000000001','Ana García',1,1,7,8.7);
INSERT INTO estudiante_modalidad VALUES ('00000000-0000-0000-0000-000000000001','hibrido');
INSERT INTO estudiante_area_interes VALUES ('00000000-0000-0000-0000-000000000001',1),('00000000-0000-0000-0000-000000000001',2),('00000000-0000-0000-0000-000000000001',3);
INSERT INTO estudiante_habilidad VALUES ('00000000-0000-0000-0000-000000000001',1,'domina'),('00000000-0000-0000-0000-000000000001',2,'domina'),('00000000-0000-0000-0000-000000000001',5,'conoce');
INSERT INTO documento(estudiante_id,tipo,nombre_archivo,ruta,tamano_bytes,es_predeterminado)
  VALUES ('00000000-0000-0000-0000-000000000001','cv','CV.pdf','cv/ana.pdf',1000,true);
INSERT INTO empresa(nombre,ciudad_id,dominio_correo) VALUES ('Nopal Analytics',1,'nopal.mx'),('Grupo Cenote',1,'cenote.mx');
INSERT INTO reclutador VALUES ('00000000-0000-0000-0000-000000000002',1,'Mariana R.','Líder de Talento','administrador'),
                              ('00000000-0000-0000-0000-000000000003',2,'Otro','RRHH','miembro');
INSERT INTO vacante(empresa_id,titulo,descripcion,tipo,modalidad,ciudad_id,semestre_minimo,estado,publicada_en,fecha_limite)
  VALUES (1,'Analista de Datos','d','practicas_profesionales','hibrido',1,6,'activa',now(),CURRENT_DATE+12);
INSERT INTO vacante(empresa_id,titulo,estado) VALUES (1,'Pasante de Finanzas','borrador');
INSERT INTO vacante_habilidad VALUES (1,1,'necesaria'),(1,2,'necesaria'),(1,4,'necesaria'),(1,3,'suma_puntos');
INSERT INTO vacante_carrera VALUES (1,1);
INSERT INTO vacante_vista(vacante_id,estudiante_id) VALUES (1,'00000000-0000-0000-0000-000000000001');
-- Ana da super like
INSERT INTO postulacion(estudiante_id,vacante_id,origen,estado,es_super_like,motivo,interes_en)
  VALUES ('00000000-0000-0000-0000-000000000001',1,'estudiante','interesado',true,'Me interesa',now());
-- la empresa la revisa e invita
UPDATE postulacion SET revisada_en=now(), estado='invitado', invitado_por='00000000-0000-0000-0000-000000000002', invitado_en=now();
-- Ana aplica con su CV
UPDATE postulacion SET estado='aplico', documento_id=1, aplico_en=now() + interval '2 hours';
INSERT INTO nota_candidato(postulacion_id,autor_id,texto) VALUES (1,'00000000-0000-0000-0000-000000000002','Buena candidata');
INSERT INTO entrevista(postulacion_id,agendada_por,inicia_en,duracion_min) VALUES (1,'00000000-0000-0000-0000-000000000002',now()+interval '1 day',45);
UPDATE postulacion SET estado='entrevista';
SELECT estado FROM postulacion_historial ORDER BY id;
SELECT * FROM match_estudiante_vacante;
SELECT * FROM perfil_completo;
SELECT * FROM resumen_estudiante;
SELECT * FROM resumen_vacante;
SELECT * FROM resumen_empresa;
SELECT * FROM respuesta_empresa;
SELECT count(*) AS tablas_sin_seguridad_por_filas FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity;

-- Reglas que deben fallar (cada una en su propio punto de guardado)
\set ON_ERROR_STOP 0
SAVEPOINT a; INSERT INTO estudiante_area_interes VALUES ('00000000-0000-0000-0000-000000000001',4); ROLLBACK TO a;
SAVEPOINT b; INSERT INTO nota_candidato(postulacion_id,autor_id,texto) VALUES (1,'00000000-0000-0000-0000-000000000003','x'); ROLLBACK TO b;
SAVEPOINT c; UPDATE vacante SET estado='activa' WHERE id=2; ROLLBACK TO c;
SAVEPOINT d; INSERT INTO postulacion(estudiante_id,vacante_id,origen,estado,interes_en) VALUES ('00000000-0000-0000-0000-000000000001',2,'estudiante','aplico',now()); ROLLBACK TO d;
SAVEPOINT e; DELETE FROM documento WHERE id=(SELECT documento_id FROM postulacion LIMIT 1); ROLLBACK TO e;
DELETE FROM auth.users WHERE id='00000000-0000-0000-0000-000000000001';
SELECT count(*) AS postulaciones_tras_borrar_cuenta FROM postulacion;
ROLLBACK;
