-- Imprime la «firma» de la estructura de la base (columnas, restricciones, índices,
-- reglas, funciones, tipos, vistas y seguridad por filas), sin datos ni orden de columnas.
-- Dos bases con la misma estructura dan exactamente el mismo texto: sirve para comparar
-- «esquema cargado desde cero» contra «migraciones aplicadas». Ignora la tabla de Alembic.
\pset format unaligned
\pset tuples_only on
SELECT 'col', table_name, column_name, data_type, coalesce(character_maximum_length::text,''), is_nullable, coalesce(column_default,''), coalesce(udt_name,'')
  FROM information_schema.columns WHERE table_schema='public' AND table_name <> 'alembic_version' ORDER BY 2,3;
SELECT 'con', conrelid::regclass::text, conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace='public'::regnamespace AND conrelid::regclass::text <> 'alembic_version' ORDER BY 2,3;
SELECT 'idx', indexdef FROM pg_indexes WHERE schemaname='public' AND tablename <> 'alembic_version' ORDER BY 2;
SELECT 'trg', tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal ORDER BY 2,3;
SELECT 'fn', proname, md5(prosrc) FROM pg_proc WHERE pronamespace='public'::regnamespace ORDER BY 2;
SELECT 'typ', t.typname, string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid GROUP BY 2 ORDER BY 2;
SELECT 'view', viewname, md5(definition) FROM pg_views WHERE schemaname='public' ORDER BY 2;
SELECT 'rls', relname, relrowsecurity FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND relname <> 'alembic_version' ORDER BY 2;
