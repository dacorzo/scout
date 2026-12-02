"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { lockScroll } from "@/lib/scroll-lock";
import type { Candidate } from "@/lib/mock-data";

interface DocReviewProps {
  candidate: Candidate;
  vacancyTitle?: string;
  onClose: () => void;
  saved?: boolean;
  onToggleSave?: () => void;
  /** 1-based position among the candidates being reviewed */
  position?: { index: number; total: number };
  onPrev?: () => void;
  onNext?: () => void;
  /** Label of the next stage, or null if the candidate can't advance further */
  nextStageLabel?: string | null;
  /** Parent confirms and performs the move (opens the CONFIRMAR dialog) */
  onAdvance?: (message: string) => void;
  onReject?: (reason: string) => void;
}

const FONT = '"Syne", system-ui, sans-serif';

const STAGE_LABEL: Partial<Record<Candidate["stage"], string>> = {
  aplico: "Aplicó",
  entrevista: "Entrevista",
  oferta: "Oferta",
};

// ─── Mock data (se reemplaza al conectar Supabase) ───────────────────────────
const MOCK_SEMESTER = "7º semestre";

type Doc = { tab: string; file: string; pages: (c: Candidate) => ReactNode[] };

const slug = (c: Candidate) => c.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "_");
const emailOf = (c: Candidate) =>
  `${c.name.split(" ")[0].toLowerCase()}.${c.name.split(" ").slice(-1)[0].toLowerCase()}@correo.mx`.normalize("NFD").replace(/[̀-ͯ]/g, "");

const QUESTIONS = [
  {
    q: "¿Qué proyecto académico te ha retado más y qué aprendiste de él?",
    a: "Mi modelo de predicción de abandono. Al principio tenía un AUC altísimo y descubrí que estaba filtrando información del futuro en las variables. Rehacerlo me enseñó a desconfiar de los resultados demasiado buenos y a documentar cada paso.",
    private: false,
  },
  {
    q: "¿Puedes trabajar presencialmente en la Roma Norte tres días a la semana?",
    a: "Sí. Vivo en la Narvarte y tengo clases por la tarde, así que puedo ir lunes, miércoles y viernes de 9 a 2.",
    private: false,
  },
  {
    q: "¿Con qué herramienta de visualización tienes más experiencia?",
    a: "Looker Studio",
    private: true,
  },
];

type Reply = { id: string; author: string; initials: string; time: string; text: string };
type Note = { id: string; author: string; initials: string; role: string; time: string; text: string; shared: boolean; replies: Reply[] };

const SEED_NOTES: Note[] = [
  {
    id: "n1",
    author: "Jorge Treviño",
    initials: "JT",
    role: "Líder de Datos",
    time: "23 nov 10:12",
    text: "Perfil muy sólido, destacó en la entrevista de caso del semestre pasado según LinkedIn.",
    shared: true,
    replies: [{ id: "r1", author: "Mariana Ruiz", initials: "MR", time: "23 nov 11:02", text: "Coincido. Me gustaría verla en la entrevista técnica." }],
  },
  {
    id: "n2",
    author: "Mariana Ruiz",
    initials: "MR",
    role: "Reclutadora",
    time: "22 nov 18:40",
    text: "Revisar con Jorge si puede empezar en enero; su carta lo menciona.",
    shared: false,
    replies: [],
  },
];

const ACTIVITY = [
  { title: "Aplicó", detail: "Envió CV, carta, portafolio y proyecto", date: "22 nov" },
  { title: "Vio la vacante completa", detail: "Pasó 6 min en la ficha", date: "19 nov" },
  { title: "Mostró interés", detail: "Con super like", date: "17 nov" },
  { title: "Descubrió la vacante", detail: "Desde Descubrir", date: "16 nov" },
];

function nowLabel() {
  const now = new Date();
  return `${now.getDate()} ${now.toLocaleString("es-MX", { month: "short" }).replace(".", "")} ${now.toTimeString().slice(0, 5)}`;
}

// ─── Document pages (mock content, rendered at 620×802 "paper" size) ─────────
const h: CSSProperties = { margin: "22px 0 8px", fontSize: 11, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "#3f7a1c" };
const entryTitle: CSSProperties = { margin: 0, fontWeight: 700, fontSize: 12.5 };
const entryMeta: CSSProperties = { margin: "1px 0 4px", fontSize: 10.5, color: "#6b6b6b" };
const para: CSSProperties = { margin: "0 0 12px" };

function PageHeader({ c, subtitle }: { c: Candidate; subtitle?: string }) {
  return (
    <>
      <p style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1 }}>{c.name}</p>
      <p style={{ margin: "6px 0 0", fontSize: 11, color: "#4d4d4d" }}>{subtitle ?? `${c.university} · ${c.career} · ${emailOf(c)}`}</p>
      <div style={{ margin: "16px 0 0", height: 3, width: 64, background: "#abeb68" }} />
    </>
  );
}

function SketchBox({ label, height = 150 }: { label: string; height?: number }) {
  return (
    <div style={{ height, borderRadius: 6, background: "linear-gradient(135deg, #e6f4d6, #cfe3ef)", display: "flex", alignItems: "flex-end", padding: 10, fontSize: 10, color: "#3f6b43", fontWeight: 700, margin: "6px 0 12px" }}>
      {label}
    </div>
  );
}

const DOCS: Doc[] = [
  {
    tab: "CV",
    file: "CV",
    pages: (c) => [
      <>
        <PageHeader c={c} />
        <p style={h}>Experiencia</p>
        <p style={entryTitle}>Becaria de Análisis · Fundación Educa México</p>
        <p style={entryMeta}>Ene 2026 – Jun 2026 · CDMX</p>
        <p style={{ margin: 0 }}>Automaticé el reporte mensual de asistencia con Python y SQL, reduciendo de 2 días a 20 minutos su preparación.</p>
        <p style={{ ...entryTitle, marginTop: 10 }}>Asistente de investigación · {c.university}</p>
        <p style={entryMeta}>Ago 2025 – Dic 2025</p>
        <p style={{ margin: 0 }}>Limpieza y análisis de encuestas de movilidad para un proyecto del departamento.</p>
        <p style={h}>Proyectos</p>
        <p style={entryTitle}>Predicción de abandono escolar</p>
        <p style={{ margin: 0 }}>Modelo de clasificación con validación temporal; dashboard en Looker Studio para coordinadores.</p>
        <p style={{ ...entryTitle, marginTop: 10 }}>Mapa de precios de vivienda CDMX</p>
        <p style={{ margin: 0 }}>Scraping, geocodificación y visualización por colonia.</p>
        <p style={h}>Educación</p>
        <p style={entryTitle}>{c.career} · {c.university}</p>
        <p style={entryMeta}>2023 – 2027 · Promedio {c.gpa.toFixed(1)}</p>
        <p style={h}>Habilidades</p>
        <p style={{ margin: 0 }}>Python (pandas, scikit-learn) · SQL · Excel avanzado · Looker Studio · Git · Inglés B2</p>
      </>,
      <>
        <p style={h}>Cursos y certificaciones</p>
        <p style={entryTitle}>Google Data Analytics Professional Certificate</p>
        <p style={entryMeta}>Coursera · 2025</p>
        <p style={{ ...entryTitle, marginTop: 10 }}>SQL para análisis de datos</p>
        <p style={entryMeta}>Platzi · 2024</p>
        <p style={h}>Actividades</p>
        <p style={entryTitle}>Club de Ciencia de Datos · {c.university}</p>
        <p style={entryMeta}>2024 – hoy · Coordinación de talleres</p>
        <p style={{ margin: 0 }}>Organizo talleres mensuales de Python para estudiantes de primeros semestres.</p>
        <p style={{ ...entryTitle, marginTop: 10 }}>Voluntariado · Techo México</p>
        <p style={entryMeta}>2023</p>
        <p style={h}>Idiomas</p>
        <p style={{ margin: 0 }}>Español (nativo) · Inglés (B2, TOEFL 92)</p>
        <p style={h}>Referencias</p>
        <p style={{ margin: 0 }}>Disponibles a solicitud.</p>
      </>,
    ],
  },
  {
    tab: "Carta de presentación",
    file: "Carta",
    pages: (c) => [
      <>
        <PageHeader c={c} subtitle={`Ciudad de México · ${emailOf(c)}`} />
        <p style={{ margin: "28px 0 16px" }}>Estimado equipo de reclutamiento:</p>
        <p style={para}>
          Les escribo con mucho entusiasmo para postularme a la vacante. Estudio {c.career} en {c.university} y en los últimos dos años he buscado oportunidades para aplicar lo que aprendo en clase a problemas reales.
        </p>
        <p style={para}>
          En mi beca en Fundación Educa México automaticé el reporte mensual de asistencia, lo que liberó casi dos días de trabajo al equipo cada mes. Ese proyecto me enseñó que el valor de los datos está en que alguien pueda tomar una decisión con ellos.
        </p>
        <p style={para}>
          Me interesa especialmente su empresa porque construyen productos que usan miles de personas, y me gustaría aprender de un equipo que mide con cuidado el impacto de lo que hace. Podría empezar en enero y trabajar tres días presenciales.
        </p>
        <p style={para}>Gracias por su tiempo. Quedo atenta a sus comentarios.</p>
        <p style={{ margin: "28px 0 0", fontWeight: 700 }}>{c.name}</p>
      </>,
    ],
  },
  {
    tab: "Portafolio",
    file: "Portafolio",
    pages: (c) => [
      <>
        <PageHeader c={c} subtitle="Portafolio · selección de proyectos 2024 – 2026" />
        <p style={h}>01 · Predicción de abandono escolar</p>
        <SketchBox label="Dashboard en Looker Studio" height={180} />
        <p style={para}>Modelo de clasificación que ayuda a coordinadores a identificar a tiempo a estudiantes en riesgo. Validación temporal para evitar fuga de información.</p>
        <p style={entryMeta}>Python · scikit-learn · Looker Studio</p>
      </>,
      <>
        <p style={h}>02 · Mapa de precios de vivienda CDMX</p>
        <SketchBox label="Mapa por colonia" height={200} />
        <p style={para}>Scraping de 12,000 anuncios, limpieza y geocodificación. Visualización interactiva del precio por m² por colonia.</p>
        <p style={entryMeta}>Python · GeoPandas · Folium</p>
        <p style={h}>03 · Reporte de asistencia automatizado</p>
        <SketchBox label="Antes: 2 días · Después: 20 min" height={110} />
        <p style={entryMeta}>SQL · Python · Google Sheets API</p>
      </>,
    ],
  },
  {
    tab: "Proyecto",
    file: "Proyecto_final",
    pages: (c) => [
      <>
        <PageHeader c={c} subtitle={`Proyecto final · ${c.career} · ${c.university}`} />
        <p style={{ margin: "22px 0 0", fontSize: 17, fontWeight: 800, letterSpacing: "-0.02em" }}>Detección temprana de abandono escolar con datos administrativos</p>
        <p style={h}>Resumen</p>
        <p style={para}>Se construyó un modelo que estima la probabilidad de que un estudiante abandone en el siguiente semestre a partir de su historial académico, asistencia y uso de servicios escolares.</p>
        <p style={h}>Metodología</p>
        <p style={para}>Validación temporal por cohortes, comparación de regresión logística y gradient boosting, y análisis de importancia de variables con SHAP.</p>
        <SketchBox label="Curva ROC por cohorte" height={150} />
      </>,
      <>
        <p style={h}>Resultados</p>
        <p style={para}>El modelo final alcanzó un AUC de 0.81 en la cohorte 2025, identificando al 64 % de los casos de abandono con un mes de anticipación.</p>
        <SketchBox label="Importancia de variables" height={170} />
        <p style={h}>Aprendizajes</p>
        <p style={para}>Un primer modelo con AUC de 0.97 resultó usar información del futuro. Rehacer el pipeline con cortes temporales estrictos fue la parte más valiosa del proyecto.</p>
      </>,
    ],
  },
];

const fileName = (d: Doc, c: Candidate) => `${d.file}_${slug(c)}.pdf`;
const fileMeta = (n: number) => `${n} ${n === 1 ? "pág" : "págs"} · PDF`;

// ─── Styles ──────────────────────────────────────────────────────────────────
const CSS = `
@keyframes dr-drIn  { from { transform: translateY(100%) } to { transform: translateY(0) } }
@keyframes dr-drOut { from { transform: translateY(0) } to { transform: translateY(100%) } }
@keyframes dr-scIn  { from { opacity: 0 } to { opacity: 1 } }
@keyframes dr-scOut { from { opacity: 1 } to { opacity: 0 } }
@keyframes dvIn  { from { opacity: 0; transform: scale(.98) } to { opacity: 1; transform: none } }
@keyframes swapIn { from { opacity: 0; transform: translateX(10px) } to { opacity: 1; transform: none } }
.dr-scrim        { animation: dr-scIn 0.3s ease both; }
.dr-scrim.is-closing { animation: dr-scOut 0.3s ease both; }
.dr-drawer       { animation: dr-drIn 0.45s cubic-bezier(0.16, 1, 0.3, 1) both; }
.dr-drawer.is-closing { animation: dr-drOut 0.3s cubic-bezier(0.7, 0, 0.84, 0) both; }
.dr-swap         { animation: swapIn .3s cubic-bezier(.16,1,.3,1) both; }
.dr-expanded     { animation: dvIn .25s cubic-bezier(.16,1,.3,1) both; }
.dr-close:hover  { background: #0d0d0d !important; color: #f5f5f0 !important; border-color: #0d0d0d !important; }
.dr-round:hover:not(:disabled) { border-color: #0d0d0d !important; }
.dr-download:hover, .dr-viewer-btn:hover { color: #abeb68 !important; }
.dr-tab          { transition: opacity 150ms ease, transform 150ms ease; }
.dr-tab.is-inactive { opacity: 0.55; }
.dr-tab.is-inactive:hover { opacity: 1; transform: translateY(-2px); }
.dr-textarea:focus { border-color: #0d0d0d !important; outline: none; }
.dr-field:focus  { outline: 2px solid #abeb68; outline-offset: 1px; }
.dr-link:hover   { text-decoration: underline; text-underline-offset: 3px; }
.dr-pages        { scrollbar-width: thin; scrollbar-color: rgba(245,245,240,0.25) transparent; }
@media (prefers-reduced-motion: reduce) {
  .dr-scrim, .dr-drawer, .dr-scrim.is-closing, .dr-drawer.is-closing, .dr-swap, .dr-expanded { animation-duration: 1ms; }
}
`;

const sectionHeading: CSSProperties = { margin: "0 0 4px", fontSize: 13, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "#3f7a1c" };

const roundBtn: CSSProperties = {
  width: 36,
  height: 36,
  borderRadius: 18,
  border: "1px solid #e8e8e3",
  background: "#ffffff",
  color: "#0d0d0d",
  fontFamily: FONT,
  fontSize: 16,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  transition: "border-color 150ms",
};

const barLabel: CSSProperties = { display: "block", marginBottom: 8, fontSize: 12, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "#abeb68" };

const PAGE_W = 620;
const PAGE_H = 802;
const PAGE_GAP = 16;

// ─── Sub-components ──────────────────────────────────────────────────────────
/** Pages scaled to fit the viewer's width; the viewer scrolls vertically. */
function DocPages({ pages, maxWidth, pagesRef }: { pages: ReactNode[]; maxWidth?: number; pagesRef?: React.Ref<HTMLDivElement> }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.6);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth - 8; // room for the scrollbar
      const target = maxWidth ? Math.min(w, maxWidth) : w;
      if (target > 0) setK(target / PAGE_W);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxWidth]);

  const totalH = pages.length * PAGE_H + (pages.length - 1) * PAGE_GAP;
  return (
    <div ref={boxRef} className="dr-pages" tabIndex={0} aria-label="Documento" style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", outline: "none" }}>
      <div style={{ width: PAGE_W * k, height: totalH * k, margin: "0 auto", position: "relative" }}>
        <PagesColumn pages={pages} pagesRef={pagesRef} style={{ transform: `scale(${k})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }} />
      </div>
    </div>
  );
}

/** The column of white pages at full size (DocPages scales it to fit). */
function PagesColumn({ pages, pagesRef, style }: { pages: ReactNode[]; pagesRef?: React.Ref<HTMLDivElement>; style?: CSSProperties }) {
  return (
    <div ref={pagesRef} style={{ width: PAGE_W, display: "flex", flexDirection: "column", gap: PAGE_GAP, ...style }}>
      {pages.map((page, i) => (
        <div key={i} data-page style={{ width: PAGE_W, height: PAGE_H, boxSizing: "border-box", background: "#ffffff", color: "#0d0d0d", borderRadius: 4, boxShadow: "0 12px 32px rgba(0,0,0,0.45)", padding: "52px 56px", fontSize: 12, lineHeight: 1.5, overflow: "hidden", position: "relative", fontFamily: FONT }}>
          {page}
          <span style={{ position: "absolute", right: 28, bottom: 20, fontSize: 10, color: "#a3a39d" }}>
            {i + 1} / {pages.length}
          </span>
        </div>
      ))}
    </div>
  );
}

// Download rendered pages (mock: an HTML copy until real PDFs live in Supabase Storage)
function downloadPages(el: HTMLElement, name: string) {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.style.transform = "none";
  clone.style.position = "static";
  clone.style.margin = "0 auto";
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${name}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&display=swap">
<style>body{margin:0;padding:32px 0;background:#e8e8e3}@media print{body{background:#fff;padding:0}[data-page]{box-shadow:none!important;break-after:page}}</style>
</head><body>${clone.outerHTML}</body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/\.pdf$/, ".html");
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ─── CV outside DocReview (Candidate profile) ────────────────────────────────
const CV_DOC = () => DOCS.find((d) => d.tab === "CV") ?? DOCS[0];
export const cvFileName = (c: Candidate) => fileName(CV_DOC(), c);

/** Renders the candidate's CV off-screen and downloads it, without opening a viewer. */
export function downloadCv(c: Candidate) {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(<PagesColumn pages={CV_DOC().pages(c)} />));
  const el = host.firstElementChild as HTMLElement | null;
  if (el) downloadPages(el, cvFileName(c));
  root.unmount();
}

/** Full-screen CV viewer, same look as DocReview's expanded view. Esc closes only this. */
export function CvViewer({ candidate, onClose }: { candidate: Candidate; onClose: () => void }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pages = CV_DOC().pages(candidate);
  useEffect(() => {
    closeRef.current?.focus();
    // Capture on document runs before the profile's window listener, so Esc doesn't close both
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <div
      className="dr-expanded"
      role="dialog"
      aria-modal="true"
      aria-label={cvFileName(candidate)}
      onClick={(e) => e.stopPropagation()}
      style={{ position: "fixed", inset: 0, zIndex: 95, background: "#0d0d0d", display: "flex", flexDirection: "column", padding: "20px 32px 0", gap: 16, fontFamily: FONT }}
    >
      <style>{CSS}</style>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <p style={{ margin: 0, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14 }}>
          <span style={{ fontWeight: 700, color: "#f5f5f0" }}>{cvFileName(candidate)}</span>
          <span style={{ fontWeight: 400, color: "#8a8a84" }}> · {fileMeta(pages.length)}</span>
        </p>
        <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 18 }}>
          <button type="button" onClick={() => pagesRef.current && downloadPages(pagesRef.current, cvFileName(candidate))} className="dr-download" style={{ border: 0, background: "transparent", padding: 0, fontFamily: FONT, fontSize: 14, fontWeight: 600, color: "#f5f5f0", cursor: "pointer", transition: "color 150ms" }}>
            Descargar →
          </button>
          <button ref={closeRef} type="button" onClick={onClose} className="dr-viewer-btn" aria-label="Cerrar CV" title="Cerrar (Esc)" style={{ border: 0, background: "rgba(245,245,240,0.1)", width: 34, height: 34, borderRadius: 17, color: "#f5f5f0", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 18, lineHeight: 1, fontFamily: FONT }}>
            ×
          </button>
        </span>
      </div>
      <DocPages pages={pages} maxWidth={900} pagesRef={pagesRef} />
    </div>
  );
}

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill={filled ? "#0d0d0d" : "none"} stroke={filled ? "#0d0d0d" : "#6b6b6b"} strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}

function EyeSlashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3l18 18" />
      <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6 0 10 7 10 7a17.6 17.6 0 0 1-3.3 4.1M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}

function ExpandIcon({ collapse = false }: { collapse?: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {collapse ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
    </svg>
  );
}

function Avatar({ initials, size }: { initials: string; size: number }) {
  return (
    <span aria-hidden style={{ width: size, height: size, borderRadius: size / 2, background: "#103713", color: "#abeb68", fontSize: size * 0.36, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
      {initials}
    </span>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────
export default function DocReview({
  candidate,
  vacancyTitle = "Analista de Datos Jr.",
  onClose,
  saved = false,
  onToggleSave,
  position,
  onPrev,
  onNext,
  nextStageLabel = "Entrevista",
  onAdvance,
  onReject,
}: DocReviewProps) {
  const [closing, setClosing] = useState(false);
  const [activeDoc, setActiveDoc] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState("");
  const [shareWithTeam, setShareWithTeam] = useState(true);
  const [notesById, setNotesById] = useState<Record<string, Note[]>>({});
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [moveTo, setMoveTo] = useState<"next" | "rechazado">(nextStageLabel ? "next" : "rechazado");
  const [message, setMessage] = useState("");
  const rightPanelRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closingRef = useRef(false);
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;
  const navRef = useRef({ onPrev, onNext });
  navRef.current = { onPrev, onNext };

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => onCloseRef.current(), 300);
  }, []);

  // Keyboard: Esc closes full screen first, then the drawer; ←/→ move between candidates
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="alertdialog"]')) return; // a confirmation dialog is on top
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
      if (e.key === "Escape") {
        if (expandedRef.current) setExpanded(false);
        else requestClose();
      } else if (!typing && !expandedRef.current && e.key === "ArrowLeft") navRef.current.onPrev?.();
      else if (!typing && !expandedRef.current && e.key === "ArrowRight") navRef.current.onNext?.();
    };
    window.addEventListener("keydown", onKey);
    const releaseScroll = lockScroll();
    return () => {
      window.removeEventListener("keydown", onKey);
      releaseScroll();
    };
  }, [requestClose]);

  // Switching candidates (arrows) resets per-candidate UI and scrolls back to the top
  useEffect(() => {
    setActiveDoc(0);
    setMoveTo(nextStageLabel ? "next" : "rechazado");
    setMessage("");
    setDraft("");
    setReplyingTo(null);
    setReplyDraft("");
    rightPanelRef.current?.scrollTo({ top: 0 });
  }, [candidate.id, nextStageLabel]);

  const doc = DOCS[activeDoc];
  const pages = doc.pages(candidate);
  const notes = notesById[candidate.id] ?? SEED_NOTES;
  const setNotes = (fn: (prev: Note[]) => Note[]) => setNotesById((m) => ({ ...m, [candidate.id]: fn(m[candidate.id] ?? SEED_NOTES) }));
  const firstName = candidate.name.split(" ")[0];
  const rejecting = moveTo === "rechazado";
  const ctaDisabled = (rejecting && message.trim() === "") || (!rejecting && !nextStageLabel);

  const saveNote = () => {
    const text = draft.trim();
    if (!text) return;
    setNotes((prev) => [{ id: `n${Date.now()}`, author: "Tú", initials: "TÚ", role: "Reclutador", time: nowLabel(), text, shared: shareWithTeam, replies: [] }, ...prev]);
    setDraft("");
  };

  const sendReply = (noteId: string) => {
    const text = replyDraft.trim();
    if (!text) return;
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, replies: [...n.replies, { id: `r${Date.now()}`, author: "Tú", initials: "TÚ", time: nowLabel(), text }] } : n)));
    setReplyDraft("");
    setReplyingTo(null);
  };

  const submitMove = () => {
    if (ctaDisabled) return;
    if (rejecting) onReject?.(message.trim());
    else onAdvance?.(message.trim());
  };

  const download = () => {
    if (pagesRef.current) downloadPages(pagesRef.current, fileName(doc, candidate));
  };

  const viewerHeader = (dark: boolean) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
      <p style={{ margin: 0, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14 }}>
        <span style={{ fontWeight: 700, color: "#f5f5f0" }}>{fileName(doc, candidate)}</span>
        <span style={{ fontWeight: 400, color: "#8a8a84" }}> · {fileMeta(pages.length)}</span>
      </p>
      <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 18 }}>
        <button type="button" onClick={download} className="dr-download" style={{ border: 0, background: "transparent", padding: 0, fontFamily: FONT, fontSize: 14, fontWeight: 600, color: "#f5f5f0", cursor: "pointer", transition: "color 150ms" }}>
          Descargar →
        </button>
        <button
          type="button"
          onClick={() => setExpanded((x) => !x)}
          className="dr-viewer-btn"
          aria-label={dark ? "Salir de pantalla completa" : "Ver en pantalla completa"}
          title={dark ? "Salir de pantalla completa (Esc)" : "Pantalla completa"}
          style={{ border: 0, background: "rgba(245,245,240,0.1)", width: 34, height: 34, borderRadius: 17, color: "#f5f5f0", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", transition: "color 150ms" }}
        >
          <ExpandIcon collapse={dark} />
        </button>
      </span>
    </div>
  );

  return (
    <div className={`dr-scrim${closing ? " is-closing" : ""}`} onClick={requestClose} style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(13,13,13,0.55)", fontFamily: FONT }}>
      <style>{CSS}</style>
      <div
        className={`dr-drawer${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dr-title"
        onClick={(e) => e.stopPropagation()}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: 32, background: "#f5f5f0", color: "#0d0d0d", borderRadius: "24px 24px 0 0", boxShadow: "0 -20px 60px rgba(0,0,0,0.3)", display: "flex", flexDirection: "column", overflow: "hidden" }}
      >
        {/* Drag handle */}
        <div aria-hidden style={{ flex: "none", height: 22, background: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ width: 44, height: 5, borderRadius: 3, background: "#d4d4cd" }} />
        </div>

        {/* Top bar */}
        <header style={{ flex: "none", background: "#ffffff", borderBottom: "1px solid #e8e8e3", padding: "6px 40px 18px", display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 16 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, color: "#6b6b6b" }}>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: "#abeb68" }} />
            {STAGE_LABEL[candidate.stage] ?? "Aplicó"} · revisión de documentos
          </span>
          <h2 id="dr-title" key={candidate.id} className="dr-swap" style={{ margin: 0, textAlign: "center", whiteSpace: "nowrap" }}>
            <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>{candidate.name}</span>
            <span style={{ fontSize: 17, fontWeight: 400, color: "#4d4d4d" }}> · {vacancyTitle}</span>
          </h2>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10 }}>
            <button type="button" className="dr-round" aria-label="Candidato anterior (←)" title="Anterior (←)" onClick={onPrev} disabled={!onPrev} style={{ ...roundBtn, opacity: onPrev ? 1 : 0.35, cursor: onPrev ? "pointer" : "not-allowed" }}>←</button>
            <span style={{ fontSize: 14, fontWeight: 600, minWidth: 44, textAlign: "center" }}>{position ? `${position.index} de ${position.total}` : "1 de 1"}</span>
            <button type="button" className="dr-round" aria-label="Candidato siguiente (→)" title="Siguiente (→)" onClick={onNext} disabled={!onNext} style={{ ...roundBtn, opacity: onNext ? 1 : 0.35, cursor: onNext ? "pointer" : "not-allowed" }}>→</button>
            <button type="button" className="dr-close" onClick={requestClose} aria-label="Cerrar" style={{ marginLeft: 8, width: 40, height: 40, borderRadius: 20, border: "1px solid #d4d4cd", background: "transparent", color: "#0d0d0d", fontFamily: FONT, fontSize: 22, lineHeight: 1, cursor: "pointer", transition: "background 150ms, color 150ms" }}>
              ×
            </button>
          </div>
        </header>

        {/* Body */}
        <div key={candidate.id} className="dr-swap" style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0, 56fr) minmax(0, 44fr)" }}>
          {/* Left: document viewer */}
          <div style={{ minHeight: 0, padding: "24px 22px 20px 40px", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ flex: 1, minHeight: 0, background: "#0d0d0d", borderRadius: 28, padding: "18px 16px 0 24px", display: "flex", flexDirection: "column", gap: 14, overflow: "hidden" }}>
              <div style={{ paddingRight: 8 }}>{viewerHeader(false)}</div>
              {!expanded && <DocPages key={activeDoc} pages={pages} pagesRef={pagesRef} />}
              {expanded && <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#8a8a84", fontSize: 14 }}>Viendo en pantalla completa…</div>}
            </div>

            <div role="tablist" aria-label="Documentos" style={{ flex: "none", display: "flex", gap: 14, overflowX: "auto", paddingTop: 4 }}>
              {DOCS.map((d, i) => {
                const active = i === activeDoc;
                return (
                  <button
                    key={d.tab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveDoc(i)}
                    className={`dr-tab${active ? "" : " is-inactive"}`}
                    style={{ flex: "none", border: 0, background: "transparent", padding: 0, fontFamily: FONT, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}
                  >
                    <span aria-hidden style={{ width: 64, height: 80, boxSizing: "border-box", background: "#1a1a1a", borderRadius: 8, border: `2px solid ${active ? "#abeb68" : "transparent"}`, padding: "12px 10px", display: "flex", flexDirection: "column", gap: 5 }}>
                      <span style={{ height: 4, width: "70%", borderRadius: 2, background: "rgba(245,245,240,0.5)" }} />
                      {[100, 85, 92, 60].map((w, j) => (
                        <span key={j} style={{ height: 3, width: `${w}%`, borderRadius: 2, background: "rgba(245,245,240,0.18)" }} />
                      ))}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: active ? 600 : 400, color: active ? "#0d0d0d" : "#6b6b6b", whiteSpace: "nowrap" }}>{d.tab}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: scrollable panel */}
          <div ref={rightPanelRef} style={{ minHeight: 0, overflowY: "auto", padding: "28px 40px 48px 22px", display: "flex", flexDirection: "column", gap: 40 }}>
            {/* Candidate header */}
            <div style={{ position: "relative", display: "flex", gap: 18, paddingRight: 40 }}>
              <span aria-hidden style={{ width: 88, height: 88, boxSizing: "border-box", flex: "none", borderRadius: 25, border: "4px solid #abeb68", background: "#103713", color: "#abeb68", fontSize: 30, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {candidate.avatarInitials}
              </span>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.1 }}>{candidate.name}</p>
                <p style={{ margin: "6px 0 0", fontSize: 16, fontWeight: 400, color: "#4d4d4d" }}>
                  {candidate.university} · {candidate.career} · {MOCK_SEMESTER}
                </p>
                <span style={{ marginTop: 12, height: 28, padding: "0 12px", borderRadius: 6, background: "#abeb68", color: "#0d0d0d", fontSize: 14, fontWeight: 800, transform: "rotate(-2deg)", display: "inline-flex", alignItems: "center" }}>
                  {candidate.match}% match
                </span>
              </div>
              <button type="button" onClick={onToggleSave} aria-pressed={saved} aria-label={saved ? "Quitar de guardados" : "Guardar candidato"} title={saved ? "Guardado" : "Guardar"} style={{ position: "absolute", right: 0, top: 4, border: 0, background: "transparent", padding: 4, cursor: "pointer" }}>
                <BookmarkIcon filled={saved} />
              </button>
            </div>

            {/* Preguntas */}
            <section>
              <h3 style={sectionHeading}>Preguntas del reclutador</h3>
              {QUESTIONS.map((item) => (
                <div key={item.q} style={{ padding: "18px 0", borderBottom: "1px solid #e8e8e3" }}>
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.4, display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <span>{item.q}</span>
                    {item.private && (
                      <span title="Solo tú ves la respuesta" style={{ flex: "none", marginTop: 3, display: "inline-flex" }}>
                        <EyeSlashIcon />
                        <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Solo tú ves la respuesta</span>
                      </span>
                    )}
                  </p>
                  <p style={{ margin: "8px 0 0", fontSize: 17, lineHeight: 1.55, color: "#262626" }}>{item.a}</p>
                </div>
              ))}
            </section>

            {/* Notas */}
            <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h3 style={sectionHeading}>Notas del reclutador</h3>
              <textarea
                className="dr-textarea"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Escribe una nota sobre ${firstName}…`}
                rows={3}
                style={{ width: "100%", boxSizing: "border-box", padding: "14px 16px", border: "1px solid #e8e8e3", borderRadius: 8, background: "#ffffff", fontFamily: FONT, fontSize: 16, lineHeight: 1.55, color: "#0d0d0d", resize: "vertical", transition: "border-color 150ms" }}
              />
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 14, cursor: "pointer" }}>
                  <input type="checkbox" checked={shareWithTeam} onChange={(e) => setShareWithTeam(e.target.checked)} style={{ position: "absolute", opacity: 0, width: 1, height: 1 }} />
                  <span aria-hidden style={{ width: 20, height: 20, boxSizing: "border-box", borderRadius: 5, border: `1.5px solid ${shareWithTeam ? "#0d0d0d" : "#a3a39d"}`, background: shareWithTeam ? "#0d0d0d" : "#ffffff", color: "#f5f5f0", fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {shareWithTeam ? "✓" : ""}
                  </span>
                  Compartir con mi equipo
                </label>
                <button
                  type="button"
                  onClick={saveNote}
                  disabled={!draft.trim()}
                  style={{ height: 44, padding: "0 22px", borderRadius: 15, border: 0, fontFamily: FONT, fontSize: 15, fontWeight: 700, background: draft.trim() ? "#0d0d0d" : "#e8e8e3", color: draft.trim() ? "#f5f5f0" : "#a3a39d", cursor: draft.trim() ? "pointer" : "not-allowed" }}
                >
                  Guardar nota
                </button>
              </div>

              <div style={{ marginTop: 8, border: "1px solid #e8e8e3", borderRadius: 12, background: "#ffffff", overflow: "hidden" }}>
                <div style={{ padding: "14px 18px", borderBottom: "1px solid #e8e8e3", display: "flex", alignItems: "baseline", gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 800 }}>Historial de notas</span>
                  <span style={{ fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>{notes.length}</span>
                </div>
                {notes.map((n, idx) => (
                  <div key={n.id} style={{ padding: "16px 18px", borderTop: idx === 0 ? "none" : "1px solid #e8e8e3", display: "grid", gridTemplateColumns: "36px 1fr", gap: 12 }}>
                    <Avatar initials={n.initials} size={36} />
                    <div style={{ minWidth: 0 }}>
                      <p style={{ margin: 0, fontSize: 14 }}>
                        <span style={{ fontWeight: 700 }}>{n.author}</span>
                        <span style={{ fontWeight: 400, color: "#6b6b6b" }}> · {n.role} · {n.time}</span>
                      </p>
                      <p style={{ margin: "4px 0 0", fontSize: 16, lineHeight: 1.55, color: "#262626" }}>{n.text}</p>
                      <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 14, fontSize: 13 }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: n.shared ? "#3f7a1c" : "#6b6b6b" }}>
                          <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: n.shared ? "#3f7a1c" : "#a3a39d" }} />
                          {n.shared ? "Compartida con el equipo" : "Privada · solo tú"}
                        </span>
                        <button
                          type="button"
                          className="dr-link"
                          aria-expanded={replyingTo === n.id}
                          onClick={() => {
                            setReplyingTo((cur) => (cur === n.id ? null : n.id));
                            setReplyDraft("");
                          }}
                          style={{ border: 0, background: "transparent", padding: 0, fontFamily: FONT, fontSize: 13, fontWeight: 600, color: "#0d0d0d", cursor: "pointer" }}
                        >
                          {replyingTo === n.id ? "Cancelar" : "Responder"}
                        </button>
                      </div>
                      {n.replies.map((r) => (
                        <div key={r.id} style={{ marginTop: 12, paddingLeft: 14, borderLeft: "2px solid #e8e8e3", display: "grid", gridTemplateColumns: "28px 1fr", gap: 10 }}>
                          <Avatar initials={r.initials} size={28} />
                          <div>
                            <p style={{ margin: 0, fontSize: 13 }}>
                              <span style={{ fontWeight: 700 }}>{r.author}</span>
                              <span style={{ fontWeight: 400, color: "#6b6b6b" }}> · {r.time}</span>
                            </p>
                            <p style={{ margin: "2px 0 0", fontSize: 15, lineHeight: 1.55, color: "#262626" }}>{r.text}</p>
                          </div>
                        </div>
                      ))}
                      {replyingTo === n.id && (
                        <div className="dr-swap" style={{ marginTop: 12, paddingLeft: 14, borderLeft: "2px solid #abeb68", display: "flex", gap: 8, alignItems: "flex-start" }}>
                          <textarea
                            autoFocus
                            aria-label={`Responder a ${n.author}`}
                            className="dr-textarea"
                            rows={2}
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                sendReply(n.id);
                              }
                            }}
                            placeholder={`Responde a ${n.author.split(" ")[0]}…`}
                            style={{ flex: 1, boxSizing: "border-box", padding: "10px 12px", border: "1px solid #e8e8e3", borderRadius: 8, background: "#ffffff", fontFamily: FONT, fontSize: 15, lineHeight: 1.5, color: "#0d0d0d", resize: "vertical" }}
                          />
                          <button
                            type="button"
                            onClick={() => sendReply(n.id)}
                            disabled={!replyDraft.trim()}
                            style={{ height: 40, padding: "0 16px", border: 0, borderRadius: 12, fontFamily: FONT, fontSize: 14, fontWeight: 700, background: replyDraft.trim() ? "#0d0d0d" : "#e8e8e3", color: replyDraft.trim() ? "#f5f5f0" : "#a3a39d", cursor: replyDraft.trim() ? "pointer" : "not-allowed" }}
                          >
                            Enviar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Actividad */}
            <section>
              <h3 style={{ ...sectionHeading, marginBottom: 12 }}>Historial de actividad</h3>
              <ol style={{ position: "relative", margin: 0, padding: 0, listStyle: "none" }}>
                <span aria-hidden style={{ position: "absolute", left: 17, top: 10, bottom: 10, width: 2, background: "#e8e8e3" }} />
                {ACTIVITY.map((ev, i) => {
                  const first = i === 0;
                  return (
                    <li key={ev.title} style={{ position: "relative", display: "grid", gridTemplateColumns: "36px 1fr auto", gap: 16, alignItems: "center", padding: "10px 0" }}>
                      <span aria-hidden style={{ width: 36, height: 36, boxSizing: "border-box", borderRadius: 18, background: first ? "#abeb68" : "#ffffff", border: first ? "none" : "2px solid #d4d4cd", color: "#0d0d0d", fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {first ? "✓" : ""}
                      </span>
                      <div>
                        <p style={{ margin: 0, fontSize: 16, fontWeight: first ? 800 : 600 }}>{ev.title}</p>
                        <p style={{ margin: "2px 0 0", fontSize: 14, color: "#6b6b6b" }}>{ev.detail}</p>
                      </div>
                      <span style={{ fontSize: 14, fontWeight: 600, color: first ? "#3f7a1c" : "#6b6b6b" }}>{ev.date}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>
        </div>

        {/* Bottom action bar */}
        <footer style={{ flex: "none", borderTop: "1px solid #e8e8e3", padding: "18px 40px", background: "#103713", display: "grid", gridTemplateColumns: "260px minmax(0, 1fr) auto", gap: 16, alignItems: "start" }}>
          <label>
            <span style={barLabel}>Mover a</span>
            <span style={{ position: "relative", display: "block" }}>
              <select
                className="dr-field"
                value={moveTo}
                onChange={(e) => setMoveTo(e.target.value as "next" | "rechazado")}
                style={{ width: "100%", height: 48, appearance: "none", WebkitAppearance: "none", padding: "0 36px 0 14px", border: "1px solid #d4d4cd", borderRadius: 8, background: "#ffffff", fontFamily: FONT, fontSize: 15, fontWeight: 600, color: rejecting ? "#c0392b" : "#0d0d0d", cursor: "pointer" }}
              >
                {nextStageLabel && <option value="next">{nextStageLabel}</option>}
                <option value="rechazado">Rechazado</option>
              </select>
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", right: 14, top: 17, pointerEvents: "none" }}>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </span>
          </label>

          <label>
            <span style={barLabel}>
              Mensaje para {firstName} · {rejecting ? "obligatorio" : "opcional"}
            </span>
            <input
              className="dr-field"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitMove();
              }}
              placeholder={rejecting ? "Explica brevemente el motivo…" : `Escribe algo para ${firstName}…`}
              style={{ width: "100%", boxSizing: "border-box", height: 48, padding: "0 14px", border: `1px solid ${rejecting && !message.trim() ? "#e8a79d" : "#d4d4cd"}`, borderRadius: 8, background: "#ffffff", fontFamily: FONT, fontSize: 15, color: "#0d0d0d" }}
            />
          </label>

          <div>
            <span aria-hidden style={{ ...barLabel, color: "transparent", userSelect: "none" }}>.</span>
            <button
              type="button"
              onClick={submitMove}
              disabled={ctaDisabled}
              style={{
                height: 48,
                padding: "0 24px",
                border: 0,
                borderRadius: 15,
                fontFamily: FONT,
                fontSize: 15,
                fontWeight: 700,
                whiteSpace: "nowrap",
                cursor: ctaDisabled ? "not-allowed" : "pointer",
                background: ctaDisabled ? "#e8e8e3" : rejecting ? "#c0392b" : "#abeb68",
                color: ctaDisabled ? "#a3a39d" : rejecting ? "#ffffff" : "#0d0d0d",
              }}
            >
              {rejecting ? "Rechazar y enviar" : `Mover a ${nextStageLabel ?? "…"} →`}
            </button>
          </div>
        </footer>
      </div>

      {/* Full-screen document view */}
      {expanded && (
        <div
          className="dr-expanded"
          role="dialog"
          aria-modal="true"
          aria-label={`${fileName(doc, candidate)} en pantalla completa`}
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", inset: 0, zIndex: 95, background: "#0d0d0d", display: "flex", flexDirection: "column", padding: "20px 32px 0", gap: 16 }}
        >
          {viewerHeader(true)}
          <DocPages key={`full-${activeDoc}`} pages={pages} maxWidth={900} pagesRef={pagesRef} />
        </div>
      )}
    </div>
  );
}
