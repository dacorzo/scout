-- Prueba de reglas y vistas con datos de ejemplo. Todo se deshace al final.
-- Correr DESPUÉS de 00_auth_de_prueba.sql y de schema.sql, en una base de prueba.
-- Resultado esperado:
--   · historial: (vacío) → interesado, interesado → invitado, invitado → aplico,
--     aplico → entrevista, entrevista → oferta
--   · las 6 vistas responden; 0 tablas sin seguridad por filas
--   · exactamente 14 errores, en este orden:
--       1. «Un estudiante puede elegir hasta 3 áreas de interés»
--       2. «El reclutador no es de la empresa de esta vacante»
--       3. vacante_check1 (publicar un borrador incompleto)
--       4. «Una postulación empieza como «interesado» o «invitado»»
--       5. «Una empresa puede elegir hasta 3 valores»
--       6. «Una vacante puede tener hasta 5 preguntas»
--       7. «La respuesta no corresponde al tipo de la pregunta»
--       8. «La opción elegida no es de esta pregunta»
--       9. empresa_check (verificada sin fecha ni método)
--      10. «Cambio de estado no permitido: oferta → aplico»
--      11. «Falta el CV para aplicar»
--      12. «Falta registrar la oferta»
--      13. «Ya usaron sus 0 invitaciones directas de este mes»
--      14. entrevista_check1 (entrevista «agendada» sin hora)
--   · versión 5: historial con quién hizo cada cambio (cambiado_por) y el mensaje
--     de scout.mensaje_historial: 5 cambios con quien, 1 sin quien, «Prueba de mensaje»
--   · versión 5: borrar la empresa (0 postulaciones), la cuenta del reclutador
--     (5 cambios sin quien: sus 4 y el que no tenía) y la del estudiante (0 en el historial) no falla
--   · al borrar el CV original de su biblioteca: la copia enviada sigue (1 documento)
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
INSERT INTO vacante_habilidad VALUES (1,1,'necesaria',1),(1,2,'necesaria',2),(1,4,'necesaria',3),(1,3,'suma_puntos',1);
INSERT INTO valor(nombre) VALUES ('Aprendizaje continuo'),('Transparencia'),('Impacto social'),('Innovación');
INSERT INTO empresa_valor VALUES (1,1),(1,2),(1,3);
INSERT INTO vacante_universidad VALUES (1,1);
INSERT INTO vacante_beneficio(vacante_id,orden,texto) VALUES (1,1,'Mentora asignada');
INSERT INTO vacante_pregunta(vacante_id,orden,texto,tipo) VALUES
  (1,1,'¿Qué proyecto te ha retado más?','texto_libre'),
  (1,2,'¿Puedes ir presencial tres días?','si_no'),
  (1,3,'¿Con qué herramienta de visualización tienes más experiencia?','opcion_multiple'),
  (1,4,'Pregunta 4','texto_libre'),(1,5,'Pregunta 5','texto_libre');
INSERT INTO vacante_pregunta_opcion(pregunta_id,orden,texto)
  SELECT id, n, t FROM vacante_pregunta, (VALUES (1,'Power BI'),(2,'Tableau'),(3,'Looker Studio')) o(n,t) WHERE orden = 3;
INSERT INTO vacante_carrera VALUES (1,1);
INSERT INTO vacante_vista(vacante_id,estudiante_id) VALUES (1,'00000000-0000-0000-0000-000000000001');
-- Ana da super like (versión 5: quién hace cada cambio va en scout.usuario_id)
SELECT set_config('scout.usuario_id', '00000000-0000-0000-0000-000000000001', true);
INSERT INTO postulacion(estudiante_id,vacante_id,origen,estado,es_super_like,motivo,interes_en)
  VALUES ('00000000-0000-0000-0000-000000000001',1,'estudiante','interesado',true,'Me interesa',now());
-- la empresa la revisa e invita
SELECT set_config('scout.usuario_id', '00000000-0000-0000-0000-000000000002', true);
UPDATE postulacion SET revisada_en=now(), estado='invitado', invitado_por='00000000-0000-0000-0000-000000000002', invitado_en=now();
-- Ana manda su CV y sus respuestas, y aplica
INSERT INTO postulacion_documento(postulacion_id,tipo,documento_id,ruta,nombre_archivo)
  VALUES (1,'cv',1,'postulaciones/1/cv.pdf','CV.pdf');
INSERT INTO respuesta_pregunta(postulacion_id,pregunta_id,texto) SELECT 1,id,'Mi modelo de abandono' FROM vacante_pregunta WHERE orden IN (1,4,5);
INSERT INTO respuesta_pregunta(postulacion_id,pregunta_id,si_no) SELECT 1,id,true FROM vacante_pregunta WHERE orden=2;
INSERT INTO respuesta_pregunta(postulacion_id,pregunta_id,opcion_id)
  SELECT 1,p.id,o.id FROM vacante_pregunta p JOIN vacante_pregunta_opcion o ON o.pregunta_id=p.id WHERE p.orden=3 AND o.orden=3;
SELECT set_config('scout.usuario_id', '00000000-0000-0000-0000-000000000001', true);
UPDATE postulacion SET estado='aplico', aplico_en=now() + interval '2 hours', match_al_postular=65;
SELECT set_config('scout.usuario_id', '00000000-0000-0000-0000-000000000002', true);
UPDATE postulacion_documento SET estado_revision='aprobado', revisado_por='00000000-0000-0000-0000-000000000002', revisado_en=now();
INSERT INTO nota_candidato(postulacion_id,autor_id,texto,compartida_con_equipo) VALUES (1,'00000000-0000-0000-0000-000000000002','Buena candidata',true);
INSERT INTO nota_candidato(postulacion_id,autor_id,respuesta_a,texto) SELECT 1,'00000000-0000-0000-0000-000000000002',id,'De acuerdo' FROM nota_candidato;
-- la empresa manda la liga para agendar, Ana agenda
INSERT INTO entrevista(postulacion_id,agendada_por,enlace_agenda) VALUES (1,'00000000-0000-0000-0000-000000000002','https://agenda.ejemplo/nopal');
UPDATE postulacion SET estado='entrevista';
UPDATE entrevista SET estado='agendada', inicia_en=now()+interval '1 day', duracion_min=45;
-- oferta
INSERT INTO oferta(postulacion_id,creada_por,sueldo_mensual,fecha_inicio,duracion_meses,responder_antes_de)
  VALUES (1,'00000000-0000-0000-0000-000000000002',13000,'2027-01-11',6,CURRENT_DATE+5);
UPDATE postulacion SET estado='oferta';
-- un cambio sin usuario (como las tareas automáticas) y con mensaje
SELECT set_config('scout.usuario_id', '', true), set_config('scout.mensaje_historial', 'Prueba de mensaje', true);
UPDATE postulacion SET estado='entrevista';
SELECT set_config('scout.mensaje_historial', '', true);
SELECT estado_anterior, estado, cambiado_por, mensaje FROM postulacion_historial ORDER BY id;
UPDATE postulacion SET estado='oferta';
SELECT * FROM match_estudiante_vacante;
SELECT * FROM perfil_completo;
SELECT * FROM resumen_estudiante;
SELECT * FROM resumen_vacante;
SELECT * FROM resumen_empresa;
SELECT * FROM respuesta_empresa;
SELECT count(*) AS tablas_sin_seguridad_por_filas FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity;
-- versión 5: borrar la empresa, la cuenta del reclutador o la del estudiante no falla
-- (se deshace enseguida); en la versión 4 borrar la empresa fallaba
SAVEPOINT b1; DELETE FROM empresa WHERE id=1;
  SELECT count(*) AS postulaciones_tras_borrar_empresa FROM postulacion; ROLLBACK TO b1;
SAVEPOINT b2; DELETE FROM auth.users WHERE id='00000000-0000-0000-0000-000000000002';
  SELECT count(*) AS historial_sin_quien_tras_borrar_reclutador FROM postulacion_historial WHERE cambiado_por IS NULL; ROLLBACK TO b2;
SAVEPOINT b3; DELETE FROM auth.users WHERE id='00000000-0000-0000-0000-000000000001';
  SELECT count(*) AS historial_tras_borrar_estudiante FROM postulacion_historial; ROLLBACK TO b3;

-- Reglas que deben fallar (cada una en su propio punto de guardado)
\set ON_ERROR_STOP 0
SAVEPOINT a; INSERT INTO estudiante_area_interes VALUES ('00000000-0000-0000-0000-000000000001',4); ROLLBACK TO a;
SAVEPOINT b; INSERT INTO nota_candidato(postulacion_id,autor_id,texto) VALUES (1,'00000000-0000-0000-0000-000000000003','x'); ROLLBACK TO b;
SAVEPOINT c; UPDATE vacante SET estado='activa' WHERE id=2; ROLLBACK TO c;
SAVEPOINT d; INSERT INTO postulacion(estudiante_id,vacante_id,origen,estado,interes_en,aplico_en) VALUES ('00000000-0000-0000-0000-000000000001',2,'estudiante','aplico',now(),now()); ROLLBACK TO d;
SAVEPOINT f; INSERT INTO empresa_valor VALUES (1,4); ROLLBACK TO f;
SAVEPOINT g; INSERT INTO vacante_pregunta(vacante_id,orden,texto) VALUES (1,6,'Sexta'); ROLLBACK TO g;
SAVEPOINT h; UPDATE respuesta_pregunta SET si_no=NULL, texto='sí' WHERE pregunta_id=(SELECT id FROM vacante_pregunta WHERE orden=2); ROLLBACK TO h;
SAVEPOINT i; UPDATE respuesta_pregunta SET opcion_id=(SELECT min(id) FROM vacante_pregunta_opcion) - 1 + 100 WHERE pregunta_id=(SELECT id FROM vacante_pregunta WHERE orden=3); ROLLBACK TO i;
SAVEPOINT j; UPDATE empresa SET estado_verificacion='verificada' WHERE id=1; ROLLBACK TO j;
SAVEPOINT k; UPDATE postulacion SET estado='aplico' WHERE id=1; ROLLBACK TO k;
SAVEPOINT l; INSERT INTO postulacion(estudiante_id,vacante_id,origen,estado,invitado_por,invitado_en)
  VALUES ('00000000-0000-0000-0000-000000000001',2,'empresa','invitado','00000000-0000-0000-0000-000000000002',now());
  UPDATE postulacion SET estado='aplico', aplico_en=now() WHERE vacante_id=2; ROLLBACK TO l;
SAVEPOINT m; UPDATE postulacion SET estado='entrevista' WHERE id=1; DELETE FROM oferta; UPDATE postulacion SET estado='oferta' WHERE id=1; ROLLBACK TO m;
SAVEPOINT n; UPDATE empresa SET cupo_invitaciones_mes=0 WHERE id=1;
  INSERT INTO postulacion(estudiante_id,vacante_id,origen,estado,invitado_en) VALUES ('00000000-0000-0000-0000-000000000001',2,'empresa','invitado',now()); ROLLBACK TO n;
SAVEPOINT o; INSERT INTO entrevista(postulacion_id,estado) VALUES (1,'agendada'); ROLLBACK TO o;
DELETE FROM documento WHERE id=1;
SELECT count(*) AS documentos_enviados_tras_borrar_cv FROM postulacion_documento WHERE ruta IS NOT NULL;
DELETE FROM auth.users WHERE id='00000000-0000-0000-0000-000000000001';
SELECT count(*) AS postulaciones_tras_borrar_cuenta FROM postulacion;
ROLLBACK;
