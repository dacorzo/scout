# Scout — CLAUDE.md

Guía para Claude Code. Léela completa antes de tocar cualquier archivo.

---

## Qué es Scout

Marketplace dos lados: estudiantes universitarios de CDMX ↔ empleadores. El algoritmo de match conecta perfiles con vacantes. MVP activo: lado reclutador (web). Lado estudiante (mobile) viene después.

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, Tailwind CSS 4, Framer Motion |
| Backend | FastAPI (Python), Docker |
| Base de datos | PostgreSQL 17 vía Supabase |
| Auth | Supabase Auth (correo, Google, Microsoft) |
| Storage | Supabase Storage (CVs, fotos, portadas) |
| Lenguaje | TypeScript en frontend, Python en backend |

**Importante Next.js 15:** `params` en rutas dinámicas es una Promise. Siempre `await`:
```tsx
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
}
```

## Estructura de rutas

```
frontend/src/app/
  page.tsx                    → /                      (Login)
  signup/page.tsx             → /signup                (Registro de empresa, 4 pasos)
  (recruiter)/
    recruiter/
      page.tsx                → /recruiter             (redirige al Panel)
      dashboard/page.tsx      → /recruiter/dashboard   (Panel + WelcomeCard para cuentas nuevas)
      vacancies/
        page.tsx              → /recruiter/vacancies   (Mis vacantes)
        new/page.tsx          → /recruiter/vacancies/new  (Publicar vacante)
        success/page.tsx      → /recruiter/vacancies/success
        [id]/page.tsx         → /recruiter/vacancies/v1, v2…  (Detalle + kanban)
        [id]/edit/page.tsx    → editar vacante / continuar borrador
        [id]/CandidateModal.tsx, DocReview.tsx, CandidateProfile.tsx  (se abren sobre el detalle)
      candidates/
        page.tsx              → /recruiter/candidates  (Candidatos de todas las vacantes)
        [id]/page.tsx         → redirige a /recruiter/vacancies/{vacante}?candidate={id}
      company/page.tsx        → /recruiter/company     (Perfil de empresa)
      account/page.tsx        → /recruiter/account     (Mi cuenta: perfil, contraseña, notificaciones, equipo)
      layout.tsx              → layout compartido del lado reclutador (header, nav, transiciones)
  layout.tsx                  → root layout
```

**Deep links a candidatos:** `/recruiter/vacancies/{id}?candidate={cdX}` abre DocReview (aplicó), CandidateProfile (entrevista/oferta) o CandidateModal (resto) según la etapa, y quita el parámetro. Usa `candidateHref()` de `lib/candidate-stages.ts`. No uses localStorage para pasar estado entre pantallas.

El `layout.tsx` del grupo `(recruiter)` NO envuelve en `<main>` ni en sheet blanco — cada `page.tsx` controla su propio fondo y sheet.

**Transiciones:** todo sheet blanco lleva `className="page-sheet"`. Al cambiar de pantalla el sheet no se desvanece: se queda quieto o se desliza (Panel ↔ resto); solo su contenido hace fade. El layout mide la distancia real del deslizamiento (`--panel-sheet-offset`).

**Keyframes:** los `<style>` de cada componente son globales. Prefija los nombres de `@keyframes` con el del componente (`nd-`, `dr-`, `cp-`…) para que no se pisen.

**Cuenta demo vs. cuenta nueva:** `lib/session.ts`. Login (`/`) abre la cuenta demo (TechWave, mock data); `/signup` abre una cuenta nueva y vacía con los datos del registro. Las pantallas leen `useSession()` (null mientras no se sabe → sheet en blanco) en vez de importar mock data directo, y usan `EmptyState` (`components/EmptyState.tsx`) cuando no hay datos.

**Teléfono (≤ 760px):** las pantallas usan estilos inline, así que el layout móvil se hace con clases de `globals.css`: `m-stack` (una columna), `m-2col`, `m-pad` (gutters de 16px), `m-kanban` (columnas con scroll horizontal), `m-wrap`. Agrégalas a cualquier grid nuevo de varias columnas.

## Colores de marca

```
#103713   forest green   (fondo nav, acentos oscuros)
#abeb68   lime           (acento principal, CTAs, match alto)
#f5f5f0   off-white      (fondo del sheet, fondo de página)
#0d0d0d   near-black     (texto principal)
#6b6b6b   muted          (texto secundario, subtítulos)
#e8e8e3   border         (bordes, separadores)
#3f7a1c   dark lime      (headings de match alto en texto)
#f0a500   amber          (match medio, alertas)
```

## Tipografía

Fuente: **Syne** — pesos 400 / 600 / 700 / 800 (Syne no tiene 300 ni 900). Cargada en `globals.css` vía Google Fonts; `--font-sans` apunta a Syne. No usar Inter.

La personalidad viene del contraste extremo:
- Display (títulos de página): `fontWeight: 800`, `fontSize: 32–48px`, `letterSpacing: -0.035em` a `-0.045em`
- Subtítulos / labels: `fontWeight: 400`, `fontSize: 11–13px`, `letterSpacing: 0.12em` a `0.2em`, `textTransform: uppercase`, color muted
- Cuerpo: `fontWeight: 400`, tamaño normal
- No usar 300 ni 900 (no existen en Syne y el navegador los redondea a 400 / 800)

## Sheet blanco

El sheet es el panel blanco con bordes redondeados que flota sobre el fondo verde. Patrón:

```tsx
<div style={{
  flex: 1,
  background: "#f5f5f0",
  borderRadius: "24px 24px 0 0",
  boxShadow: "0 -12px 40px rgba(0,0,0,0.28)",
  color: "#0d0d0d",
  padding: "32px 40px 64px",
  boxSizing: "border-box",
}}>
```

En Panel el sheet empieza más abajo (debajo de la zona verde de stats). En todas las demás pantallas el sheet sube hasta casi el top del nav.

## Mock data

Archivo: `frontend/src/lib/mock-data.ts`

Tipos principales alineados con el schema de la base:

```ts
// Vacante → tabla `vacante`
type Vacancy = {
  id: string;           // "v1", "v2" en mock; INTEGER en DB
  title: string;        // vacante.titulo
  area: string;         // vacante.departamento
  companyId: string;    // vacante.empresa_id
  status: "active" | "draft";  // vacante.estado ("activa" | "borrador" en DB)
  applicants: number;   // calculado en vista resumen_vacante.interesados
  newApplicants: number;// resumen_vacante.por_revisar
  createdAt: string;
  salary?: string;
  closingDate?: string; // vacante.fecha_limite
};

// Candidato → tabla `postulacion` + `estudiante`
type Candidate = {
  id: string;           // postulacion.id en DB
  name: string;         // estudiante.nombre_completo
  university: string;   // universidad.nombre
  career: string;       // carrera.nombre
  semester: string;     // estudiante.semestre, ej. "8vo semestre"
  gpa: number;          // estudiante.promedio
  avatarInitials: string;
  avatarColor: string;
  match: number;        // vista match_estudiante_vacante.porcentaje_match
  superLike?: boolean;  // postulacion.es_super_like
  stage: "sugerido" | "mostro_interes" | "invitado_a_aplicar" | "aplico" | "entrevista" | "oferta" | "rechazado";
  // en DB: postulacion.estado = "interesado" | "invitado" | "aplico" | "entrevista" | "oferta" | "rechazado"
};
```

**Mapeo de stages mock → DB:**
| Mock (frontend) | DB `estado_postulacion` |
|---|---|
| `mostro_interes` | `interesado` |
| `invitado_a_aplicar` | `invitado` |
| `aplico` | `aplico` |
| `entrevista` | `entrevista` |
| `oferta` | `oferta` |
| `rechazado` | `rechazado` |
| `sugerido` | (no existe en DB — son candidatos con match alto sin postulación) |

## Match

Fórmula: 60 % habilidades necesarias + 15 % habilidades que suman + 10 % carrera + 10 % modalidad + 5 % semestre mínimo.

Tiers visuales:
- **Alta** ≥ 85 % → dot `#3f7a1c`, card oscura (`#103713`)
- **Media** 70–84 % → dot `#f0a500`, card blanca
- **Baja** < 70 % → dot `#a3a39d`, card blanca

(La DB usa ≥ 70 % = alta, 51–69 % = media — ajustar cuando se conecte Supabase.)

## Reglas permanentes

1. **Sin Demo reset boxes en Next.js.** El card "Reiniciar demo" es solo para artifacts de diseño. Nunca en código real.
2. **Sin `<a>` anidado dentro de `<Link>`.** `<Link>` ya renderiza `<a>`. Los CTAs dentro de un card-link deben ser `<span>`.
3. **Cards navegables:** envolver el `<article>` completo en `<Link>` para que todo el card sea clickeable. Cards de borrador: sin link.
4. **Datos estáticos primero.** Todas las pantallas usan mock data antes de conectar Supabase.
5. **Layout sin `<main>`.** El layout del grupo recruiter no envuelve en sheet — cada página lo hace.

## Pantallas construidas (lado reclutador)

Todas con mock data / localStorage hasta conectar Supabase.

| Pantalla | Ruta | Estado |
|---|---|---|
| Login | `/` | ✅ mock (cualquier dato entra al Panel) |
| Registro de empresa | `/signup` | ✅ mock, 4 pasos; verificación por dominio (`lib/email-domains.ts`) |
| Panel (Dashboard) | `/recruiter/dashboard` | ✅ mock, WelcomeCard para cuentas nuevas |
| Mis vacantes | `/recruiter/vacancies` | ✅ mock, filtros por estado |
| Publicar / editar vacante | `/recruiter/vacancies/new`, `[id]/edit` | ✅ mock, 5 pasos, borradores |
| Detalle de vacante | `/recruiter/vacancies/[id]` | ✅ mock, kanban con drag, filtros por match |
| Modal candidato · Revisión de documentos · Perfil del candidato | sobre el detalle (`?candidate=`) | ✅ mock |
| Candidatos | `/recruiter/candidates` | ✅ mock, filtros por etapa + búsqueda |
| Perfil de empresa | `/recruiter/company` | ✅ mock, editable |
| Mi cuenta | `/recruiter/account` | ✅ mock: perfil, contraseña, notificaciones, equipo |

## Pendiente

- Links reales para "Descarga la app" (login) y Términos / Aviso de privacidad (signup).
- Al conectar backend: vacantes publicadas en Mis vacantes, candidatos por vacante, auth y protección de rutas, verificación de empresa (`empresa.verificada` solo tras confirmar correo y nunca con correo personal — repetir la regla en el backend), notificaciones persistentes, badge "Empresa verificada" desde la DB.
- Las descargas de CV generan HTML; serán PDFs reales con Supabase Storage.
- DocReview no tiene layout de teléfono todavía.
- No existe la etapa "contratado" en el frontend (sí en la DB).

## Polish backlog (prioridades)

- [x] Sheet slide on nav — CSS en `globals.css` (sin Framer Motion), distancia medida en el layout
- [x] Page transition — el contenido hace fade + translateY; el sheet no
- [ ] Kanban card hover — box-shadow + translateY(-1px), 150ms
- [ ] Bar chart grow — scaleY 0→1, 0.7s
- [ ] Scout SVG logo en nav (reemplaza texto "Scout")
- [x] Bell/notification icon en nav
- [x] Tab filters funcionales en Mis vacantes y Detalle de vacante

## Artboards de diseño

Los artboards viven en un artifact de Claude Design en el Project "Scout" en claude.ai. Para traducir un artboard a código, abre ese Project en claude.ai (no en Claude Code) y pide la traducción pantalla por pantalla. Luego copia el código aquí y edítalo con Claude Code.

Nombres de pantallas en español (como aparecen en el artboard):
- Panel, Mis vacantes, Perfil de empresa, Detalle de vacante
- Publicar vacante, Perfil del candidato, Revisión de documentos
- Registro de empresa, Main (login)

## Base de datos — tablas clave

Ver `db/schema.sql` para el schema completo. Tablas más usadas en el frontend reclutador:

- `vacante` — las vacantes; `estado`: borrador, activa, pausada, cerrada
- `postulacion` — una fila por estudiante+vacante; `estado`: interesado → invitado → aplico → entrevista → oferta → contratado / rechazado
- `estudiante` — perfil del candidato
- `empresa` — perfil de la empresa del reclutador
- `reclutador` — el usuario reclutador, ligado a una empresa
- Vista `resumen_vacante` — interesados, aplicaron, visualizaciones, tasa de interés, días restantes, match promedio
- Vista `match_estudiante_vacante` — porcentaje_match y compatibilidad (alta/media/baja) por par estudiante-vacante
- Vista `resumen_empresa` — candidatos activos, sin revisar, entrevistas de la semana
