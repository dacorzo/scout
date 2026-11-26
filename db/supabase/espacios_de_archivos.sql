-- =====================================================================
-- Espacios de archivos de Supabase Storage (25-nov-2026).
-- SÓLO se corre en Supabase (en PostgreSQL normal no existe storage).
-- Se puede correr dos veces sin problema.
--
-- Como todo pasa por el backend, el backend sube y entrega los archivos
-- con la llave de servicio de Supabase; no hacen falta permisos por
-- archivo. «documentos» es privado: el backend da ligas temporales.
--
-- Rutas:
--   fotos/estudiantes/<usuario_id>/foto.jpg | portada.jpg
--   fotos/empresas/<empresa_id>/logo.png | portada.jpg | foto-<orden>.jpg
--   documentos/estudiantes/<usuario_id>/<documento_id>.pdf      (biblioteca)
--   documentos/postulaciones/<postulacion_id>/<tipo>.pdf        (copia congelada)
-- =====================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
  ('fotos',      'fotos',      true,  5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('documentos', 'documentos', false, 5242880, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
