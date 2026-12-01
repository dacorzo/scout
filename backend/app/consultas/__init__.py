"""El SQL del backend, escrito a mano y siempre con parámetros.

Las rutas no escriben SQL: llaman a estas funciones. Toda consulta del
reclutador filtra por su empresa_id DENTRO del SQL, y toda consulta del
estudiante filtra por su id (ver docs/api.md, «Permisos»).
"""
