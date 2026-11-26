-- SÓLO para probar fuera de Supabase: imita la tabla de cuentas de Supabase.
-- En Supabase NO se corre: auth.users ya existe (y ya trae email_confirmed_at).
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id UUID PRIMARY KEY, email TEXT);
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_confirmed_at TIMESTAMPTZ;
