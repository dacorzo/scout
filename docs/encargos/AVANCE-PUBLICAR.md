# Avance — Publicar Scout

Rama `publicar` (desde `origin/main` 843cd6d).

## Antes de cambiar nada (15-dic-2026)
- Backend: 307 pruebas pasan (`.venv/Scripts/python -m pytest -q`, Docker prendido).
- `frontend/`: `npm run lint` y `npm run build` sin errores.
- `student/`: `npx tsc --noEmit` y `npx expo lint` sin errores.

## Etapas
- [x] 0. Ubicarse — commit «Publicar etapa 0»
- [x] 1. Estudiante en navegador — commit «Publicar etapa 1» (subidas con File en navegador, lib/alert.ts + AlertHost, WebFrame 430 px, /restablecer, emailRedirectTo, student/.env.example). Revisado en navegador: columna a 1280, error de «¿Olvidaste…?» sin correo, /restablecer con enlace vencido. Prueba completa en etapa 4.
- [ ] 2. Aviso de que está prendiendo
- [ ] 3. render.yaml
- [ ] 4. Prueba de punta a punta
- [ ] 5. Historial
- [ ] 6. Documentos
- [ ] 7. Solicitud de unión
