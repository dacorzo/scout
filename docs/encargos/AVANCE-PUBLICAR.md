# Avance — Publicar Scout

Rama `publicar` (desde `origin/main` 843cd6d).

## Antes de cambiar nada (15-dic-2026)
- Backend: 307 pruebas pasan (`.venv/Scripts/python -m pytest -q`, Docker prendido).
- `frontend/`: `npm run lint` y `npm run build` sin errores.
- `student/`: `npx tsc --noEmit` y `npx expo lint` sin errores.

## Etapas
- [x] 0. Ubicarse — commit «Publicar etapa 0»
- [x] 1. Estudiante en navegador — commit «Publicar etapa 1» (subidas con File en navegador, lib/alert.ts + AlertHost, WebFrame 430 px, /restablecer, emailRedirectTo, student/.env.example). Revisado en navegador: columna a 1280, error de «¿Olvidaste…?» sin correo, /restablecer con enlace vencido. Prueba completa en etapa 4.
- [x] 2. Aviso de que está prendiendo — commit «Publicar etapa 2» (frontend: lib/despertar.ts + components/Despertando.tsx; student: lib/waking.ts + components/WakingNotice.tsx; límite de 90 s). La prueba con backend de 20 s se hace en la etapa 4 con un puente lento (no hay llamadas sin sesión).
- [x] 3. render.yaml — commit «Publicar etapa 3». Válido contra https://render.com/schema/render.yaml.json (0 errores). Probado: backend con su Dockerfile, ENTORNO=produccion, WEB_CONCURRENCY=1, PORT=10000 → /health ok y /health/listo 0009; reclutador con npm ci --include=dev && npm run build && npm start; estudiante con expo export y regla «todo a /index.html» (/discover da 200). Nota: el sitio estático no lleva plan ni region (Render no los acepta ahí).
- [x] 4. Prueba de punta a punta — commit «Publicar etapa 4». Backend en Docker como en Render (puerto 8001, porque el 8000 lo ocupaba otro proceso que no era de esta sesión) + puente en 8010; apps construidas. Reclutador: registro, vacante con Excel, invitar, abrir CV. Estudiante (390 y 1280): registro con foto y CV, Me interesa, aplicar. Errores: «no es PDF» y backend apagado muestran aviso. Aviso «prendiendo» a los 5 s con backend de 20 s. «Eccel» → Excel por la IA (match 40 % → 100 %, US$0.000463). Restablecer contraseña con enlace pedido con la llave de servicio: funciona. Limpieza: 0 usuarios, 0 empresas, 0 archivos. Arreglos encontrados: recargar en una pantalla interna mostraba la cuenta de ejemplo (restoreWebSession).
- [x] 5. Historial — gitleaks (Docker) sobre las 78 revisiones de todas las ramas: sin hallazgos; ningún .env subido (sólo .env.example); URLs con clave sólo de bases locales de prueba. PDFs de ejemplo: «Ana García», marcados «Documento de ejemplo de Scout», pero con correo @itam.mx y LinkedIn que parecen reales (anotado en el informe).
- [x] 6. Documentos — commit «Publicar etapas 5 y 6»: docs/publicar.md rehecho, README.md, CLAUDE.md, .github/workflows/student.yml
- [x] 7. Solicitud de unión — sin `gh`: liga y texto en INFORME-PUBLICAR-SCOUT.md
