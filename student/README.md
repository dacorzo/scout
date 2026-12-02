# Scout — app del estudiante

App móvil (Expo / React Native) del lado estudiante de Scout.

```bash
npm install
npx expo start        # abre con Expo Go (SDK 58) escaneando el QR
npx tsc --noEmit      # tipos
npx expo lint         # lint
```

- Rutas en `src/app/` (Expo Router). Componentes en `src/components/`, tokens de marca en `src/constants/theme.ts`.
- Tipos del perfil alineados con `db/schema.sql` en `src/lib/types.ts`.
- Agrega dependencias con `npx expo install <paquete>`, no con `npm install`, para que coincidan con el SDK.
