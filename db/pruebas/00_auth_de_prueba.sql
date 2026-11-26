-- SÓLO para probar fuera de Supabase: imita la tabla de cuentas de Supabase.
-- En Supabase NO se corre: auth.users ya existe.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id UUID PRIMARY KEY, email TEXT);
