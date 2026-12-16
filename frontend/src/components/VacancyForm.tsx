"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, apiAll, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import { useReady } from "@/lib/session";
import { CAMPO_VACANTE, DOCUMENTO, fecha, hoyMx, iniciales, MODALIDAD, sueldoCorto, TIPO_PUESTO } from "@/lib/format";
import type { Modalidad, NivelHabilidad, TipoDocumento, TipoPregunta, TipoPuesto, Vacante } from "@/lib/types";
import { Btn, C, CatalogPicker, ErrorBox, Loading, Notice, type Opcion } from "@/components/ui";
import { useSortable } from "@/components/useSortable";

/**
 * Publicar / editar vacante (D9–D13, fallas 3, 16, 22, 26).
 * La vacante se crea UNA vez, como borrador, la primera vez que se guarda (POST); desde ahí todo es
 * PATCH y los PUT de sus listas sobre ese mismo id. «Publicar» publica ese borrador. Los catálogos se
 * eligen de listas con buscador (nunca se adivina). Los errores del backend marcan todos sus campos.
 */

type Step = 1 | 2 | 3 | 4 | 5;
const STEPS: { title: string; desc: string }[] = [
  { title: "Lo básico", desc: "Lo esencial del puesto: qué es, dónde y cuánto paga." },
  { title: "El candidato", desc: "A quién buscas. Scout usa esto para calcular el match." },
  { title: "Habilidades", desc: "Las indispensables y las que suman puntos, en orden de importancia." },
  { title: "La vacante", desc: "Cuéntale al estudiante qué hará y por qué querría estar aquí." },
  { title: "Preguntas", desc: "Qué documentos pides y qué quieres preguntar al aplicar." },
];

type Q = { key: string; texto: string; tipo: TipoPregunta; privada: boolean; obligatoria: boolean; opciones: string[] };
type F = {
  titulo: string;
  departamento: string;
  area: Opcion[];
  modalidad: Modalidad | null;
  ciudad: Opcion[];
  colonia: string;
  tipo: TipoPuesto | null;
  horas: string;
  smin: string;
  smax: string;
  svisible: boolean;
  duracion: string;
  inicio: string;
  limite: string;
  ideal: string;
  semestre: number | null;
  promedio: string;
  // Versión 11: qué requisitos son imprescindibles (sin cumplirlos, 0 % y no ven la vacante)
  semImp: boolean;
  promImp: boolean;
  soloCarreras: boolean;
  soloUnis: boolean;
  carreras: Opcion[];
  universidades: Opcion[];
  necesarias: Opcion[];
  suman: Opcion[];
  /** Nivel que pide por habilidad (id → nivel); sin entrada = Básico. */
  niveles: Record<number, NivelHabilidad>;
  descripcion: string;
  responsabilidades: string;
  beneficios: string;
  cultura: string;
  documentos: TipoDocumento[];
  preguntas: Q[];
};

const num = (s: string | null | undefined) => (s == null || s === "" ? "" : String(Number(s)));
let qk = 0;
const nuevaQ = (): Q => ({ key: `q${++qk}`, texto: "", tipo: "texto_libre", privada: false, obligatoria: true, opciones: [] });

function vacio(cultura: string): F {
  return {
    titulo: "", departamento: "", area: [], modalidad: null, ciudad: [], colonia: "", tipo: null, horas: "", smin: "", smax: "", svisible: true,
    duracion: "", inicio: "", limite: "", ideal: "", semestre: null, promedio: "",
    // TODO(decisión 2.1): ¿semestre y promedio imprescindibles por omisión? Hoy empiezan apagados (igual que la base).
    semImp: false, promImp: false, soloCarreras: false, soloUnis: false,
    carreras: [], universidades: [], necesarias: [], suman: [], niveles: {},
    descripcion: "", responsabilidades: "", beneficios: "", cultura, documentos: [], preguntas: [],
  };
}

function toForm(v: Vacante): F {
  return {
    titulo: v.titulo,
    departamento: v.departamento ?? "",
    area: v.area_interes ? [{ id: v.area_interes.id, nombre: v.area_interes.nombre }] : [],
    modalidad: v.modalidad,
    ciudad: v.ciudad ? [{ id: v.ciudad.id, nombre: v.ciudad.nombre, detalle: v.ciudad.estado }] : [],
    colonia: v.colonia ?? "",
    tipo: v.tipo,
    horas: num(v.horas_por_semana as unknown as string),
    smin: num(v.sueldo_minimo),
    smax: num(v.sueldo_maximo),
    svisible: v.sueldo_visible ?? true,
    duracion: num(v.duracion_meses as unknown as string),
    inicio: v.fecha_inicio ?? "",
    limite: v.fecha_limite ?? "",
    ideal: v.candidato_ideal ?? "",
    semestre: v.semestre_minimo,
    promedio: v.promedio_minimo == null ? "" : String(Number(v.promedio_minimo)),
    semImp: v.semestre_minimo_imprescindible ?? false,
    promImp: v.promedio_minimo_imprescindible ?? false,
    soloCarreras: v.solo_carreras_preferidas ?? false,
    soloUnis: v.solo_universidades_preferidas ?? false,
    niveles: Object.fromEntries(v.habilidades.map((h) => [h.id, h.nivel_requerido ?? "basico"])),
    carreras: v.carreras.map((c) => ({ id: c.id, nombre: c.nombre })),
    universidades: v.universidades.map((u) => ({ id: u.id, nombre: u.nombre, detalle: u.siglas ?? undefined })),
    necesarias: v.habilidades.filter((h) => h.peso === "necesaria").sort((a, b) => a.orden - b.orden).map((h) => ({ id: h.id, nombre: h.nombre })),
    suman: v.habilidades.filter((h) => h.peso === "suma_puntos").sort((a, b) => a.orden - b.orden).map((h) => ({ id: h.id, nombre: h.nombre })),
    descripcion: v.descripcion ?? "",
    responsabilidades: v.responsabilidades.join("\n"),
    beneficios: v.beneficios.join("\n"),
    cultura: v.cultura ?? "",
    documentos: v.documentos_requeridos.filter((d) => d !== "cv"),
    preguntas: [...v.preguntas].sort((a, b) => a.orden - b.orden).map((p) => ({ key: `q${++qk}`, texto: p.texto, tipo: p.tipo, privada: p.privada, obligatoria: p.obligatoria, opciones: p.opciones.map((o) => o.texto) })),
  };
}

const t = (s: string) => s.trim() || null;
const n = (s: string) => (s.trim() === "" ? null : Number(s));
const lineas = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

/** Lo que va en POST / PATCH (todo lo que no es lista). */
function datos(f: F): Record<string, unknown> {
  return {
    titulo: f.titulo.trim(),
    departamento: t(f.departamento),
    area_interes_id: f.area[0]?.id ?? null,
    modalidad: f.modalidad,
    ciudad_id: f.ciudad[0]?.id ?? null,
    colonia: f.modalidad === "remoto" ? null : t(f.colonia),
    tipo: f.tipo,
    horas_por_semana: n(f.horas),
    sueldo_minimo: n(f.smin),
    sueldo_maximo: n(f.smax),
    sueldo_visible: f.svisible,
    fecha_limite: f.limite || null,
    candidato_ideal: t(f.ideal),
    semestre_minimo: f.semestre,
    semestre_minimo_imprescindible: f.semImp,
    promedio_minimo: n(f.promedio),
    promedio_minimo_imprescindible: f.promImp,
    solo_carreras_preferidas: f.soloCarreras,
    solo_universidades_preferidas: f.soloUnis,
    descripcion: t(f.descripcion),
    cultura: t(f.cultura),
    duracion_meses: n(f.duracion),
    fecha_inicio: f.inicio || null,
  };
}

/** Cada lista con su PUT. */
function listas(f: F): Record<string, unknown> {
  return {
    carreras: { ids: f.carreras.map((c) => c.id) },
    universidades: { ids: f.universidades.map((u) => u.id) },
    habilidades: {
      habilidades: [
        ...f.necesarias.map((h) => ({ habilidad_id: h.id, peso: "necesaria", nivel_requerido: f.niveles[h.id] ?? "basico" })),
        ...f.suman.map((h) => ({ habilidad_id: h.id, peso: "suma_puntos", nivel_requerido: f.niveles[h.id] ?? "basico" })),
      ],
    },
    responsabilidades: { textos: lineas(f.responsabilidades) },
    beneficios: { textos: lineas(f.beneficios) },
    preguntas: {
      preguntas: f.preguntas
        .filter((q) => q.texto.trim())
        .map((q) => ({ texto: q.texto.trim(), tipo: q.tipo, privada: false, obligatoria: q.obligatoria, opciones: q.tipo === "opcion_multiple" ? q.opciones.map((o) => o.trim()).filter(Boolean) : [] })),
    },
    "documentos-requeridos": { documentos: f.documentos },
  };
}

/** A qué paso pertenece cada campo que puede marcar el backend. */
function pasoDe(campo: string): Step {
  const c = campo.split(".")[0];
  if (["candidato_ideal", "semestre_minimo", "semestre_minimo_imprescindible", "promedio_minimo", "promedio_minimo_imprescindible",
       "solo_carreras_preferidas", "solo_universidades_preferidas", "carreras", "universidades", "ids"].includes(c)) return 2;
  if (c === "habilidades") return 3;
  if (["descripcion", "responsabilidades", "beneficios", "cultura", "textos"].includes(c)) return 4;
  if (["preguntas", "documentos"].includes(c)) return 5;
  return 1;
}

// Estilos del diseño original del formulario (campos planos, etiquetas pequeñas, teléfono a la derecha)
const CSS = `
@keyframes fade { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
.fade { animation: fade 0.35s cubic-bezier(.16,1,.3,1) backwards; }   /* backwards, no both: si no, la fila queda como capa y tapa las listas que se abren (ver globals.css) */
.vf-grid { display: grid; grid-template-columns: minmax(0, 1fr) 410px; gap: 56px; align-items: start; }
.vf-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.vf-steps { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); }
.pv-in { width: 100%; box-sizing: border-box; height: 44px; padding: 0 14px; border: 1px solid #e8e8e3; border-radius: 6px; background: #ffffff; font-family: inherit; font-size: 14px; color: #0d0d0d; outline: none; transition: border-color 150ms; }
.pv-in:focus, .pv-in:focus-within { border-color: #0d0d0d; }
.pv-in::placeholder { color: #a3a39d; }
.pv-in:disabled { background: #f0f0eb; color: #6b6b6b; }
textarea.pv-in { height: auto; padding: 12px 14px; line-height: 1.5; resize: vertical; }
select.pv-in { appearance: none; -webkit-appearance: none; padding-right: 34px; cursor: pointer; }
.pv-num { -moz-appearance: textfield; }
.pv-num::-webkit-outer-spin-button, .pv-num::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.pv-phone-scroll { scrollbar-width: none; }
.pv-phone-scroll::-webkit-scrollbar { display: none; }
.pv-link-btn:hover { text-decoration: underline; text-underline-offset: 4px; }
.pv-qtype { appearance: none; -webkit-appearance: none; border: 0; border-bottom: 1px solid #c9c9c3; border-radius: 0; background: transparent; padding: 4px 20px 4px 0; font-family: inherit; font-size: 13px; color: #6b6b6b; cursor: pointer; outline: none; }
.pv-qtype:focus { border-bottom-color: #0d0d0d; color: #0d0d0d; }
@media (max-width: 1180px) { .vf-grid { grid-template-columns: 1fr; } .vf-preview { display: none !important; } }
@media (max-width: 760px) {
  .vf-2, .vf-hs { grid-template-columns: 1fr !important; }
  .vf-steps { grid-template-columns: repeat(5, minmax(48px, 1fr)); overflow-x: auto; }
  .vf-st { display: none; }
  .vf-bar { grid-template-columns: 1fr !important; justify-items: stretch; }
}
@media (prefers-reduced-motion: reduce) { .fade { animation: none; } }
`;

export default function VacancyForm({ id }: { id?: number }) {
  const s = useReady();
  const router = useRouter();
  const sp = useSearchParams();
  const [server, setServer] = useState<Vacante | null>(null);
  const [f, setF] = useState<F | null>(id ? null : vacio(""));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(() => (Math.min(5, Math.max(1, Number(sp.get("paso")) || 1)) as Step));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: ReactNode } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tipoNueva, setTipoNueva] = useState<"tecnica" | "blanda">("tecnica");
  const serverRef = useRef<Vacante | null>(null);
  const creando = useRef<Promise<Vacante> | null>(null);
  const [veniaDePublicar] = useState(() => !!sp.get("publicar"));
  const prefilled = useRef(false);

  /** `vigente` evita que una respuesta vieja (otra carga que ya se reemplazó) borre lo que se escribió. */
  const load = (vigente: () => boolean = () => true) => {
    if (!id) return;
    setLoadError(null);
    api<Vacante>(`/reclutador/vacantes/${id}`)
      .then((v) => {
        if (!vigente()) return;
        serverRef.current = v;
        setServer(v);
        setF(toForm(v));
        // Venía de «Publicar» sobre un borrador recién creado y el backend dijo que faltaban datos
        if (veniaDePublicar && v.estado === "borrador" && v.faltan_para_publicar.length) {
          const fe = Object.fromEntries(v.faltan_para_publicar.map((c) => [c, `Falta ${CAMPO_VACANTE[c] ?? c}.`]));
          setCampos(fe);
          setStep(Math.min(...Object.keys(fe).map(pasoDe)) as Step);
          setMsg({ tone: "error", text: <>Para publicar la vacante faltan datos. Falta: {v.faltan_para_publicar.map((c) => CAMPO_VACANTE[c] ?? c).join(", ")}.</> });
        }
      })
      .catch((e) => vigente() && setLoadError(errorMessage(e)));
  };
  useEffect(() => {
    let vigente = true;
    load(() => vigente);
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, veniaDePublicar]);

  // Vacante nueva: «Así es la vida aquí» empieza con lo que la empresa escribió en su perfil
  useEffect(() => {
    if (id || !s || prefilled.current) return;
    prefilled.current = true;
    if (s.empresa.como_es_trabajar) setF((prev) => (prev && !prev.cultura ? { ...prev, cultura: s.empresa.como_es_trabajar ?? "" } : prev));
  }, [id, s]);

  if (!s) return null;
  const sheet: CSSProperties = { flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, padding: "32px 40px 64px", boxSizing: "border-box", minWidth: 0 };
  if (loadError)
    return (
      <div className="page-sheet m-pad" style={sheet}>
        <ErrorBox message={loadError} onRetry={() => load()} />
      </div>
    );
  if (!f)
    return (
      <div className="page-sheet m-pad" style={sheet}>
        <Loading />
      </div>
    );

  const estado = server?.estado ?? "borrador";
  const borrador = estado === "borrador";
  const verificada = s.empresa.estado_verificacion === "verificada";
  const bloqueadas = !!server?.ya_aplicaron; // preguntas y documentos ya no se cambian
  const set = <K extends keyof F>(k: K, v: F[K]) => {
    setF((prev) => (prev ? { ...prev, [k]: v } : prev));
    if (campos[k as string]) setCampos((c) => ({ ...c, [k as string]: "" }));
  };
  const err = (...keys: string[]) => keys.map((k) => campos[k] || Object.entries(campos).find(([c, m]) => m && c.startsWith(k + "."))?.[1]).find(Boolean) || undefined;

  const mostrarErrores = (e: unknown) => {
    const fe = fieldErrors(e);
    // Los errores de una lista llegan como «ids» / «textos»: se ponen en la lista que se estaba guardando
    setCampos(fe);
    const pasos = Object.keys(fe).map(pasoDe);
    if (pasos.length) setStep(Math.min(...pasos) as Step);
    const faltan = Object.keys(fe).map((c) => CAMPO_VACANTE[c]).filter(Boolean);
    setMsg({
      tone: "error",
      text: (
        <>
          {errorMessage(e)}
          {faltan.length > 1 && <> Falta: {faltan.join(", ")}.</>}
        </>
      ),
    });
  };

  /** Guarda todo lo que cambió. La primera vez crea el borrador; nunca crea otro. */
  const persist = async (): Promise<Vacante> => {
    if (creando.current) return creando.current;
    creando.current = guardar().finally(() => {
      creando.current = null;
    });
    return creando.current;
  };
  const guardar = async (): Promise<Vacante> => {
    let cur = serverRef.current;
    const d = datos(f);
    if (!cur) {
      if (!f.titulo.trim()) {
        const e = new ApiError(422, "validacion", "Ponle un título para guardar la vacante.", [{ campo: "titulo", mensaje: "Ponle un título para guardar la vacante." }]);
        throw e;
      }
      const inicial = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null && v !== ""));
      cur = await api<Vacante>("/reclutador/vacantes", { method: "POST", body: inicial });
      serverRef.current = cur;
      setServer(cur);
    } else {
      const base = datos(toForm(cur));
      const cambios = Object.fromEntries(Object.entries(d).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(base[k])));
      if (Object.keys(cambios).length) {
        cur = await api<Vacante>(`/reclutador/vacantes/${cur.id}`, { method: "PATCH", body: cambios });
        serverRef.current = cur;
        setServer(cur);
      }
    }
    const ahora = listas(f);
    const antes = listas(toForm(cur));
    for (const [k, body] of Object.entries(ahora)) {
      if (JSON.stringify(body) === JSON.stringify(antes[k])) continue;
      if (bloqueadas && (k === "preguntas" || k === "documentos-requeridos")) continue;
      cur = await api<Vacante>(`/reclutador/vacantes/${cur.id}/${k}`, { method: "PUT", body });
      serverRef.current = cur;
      setServer(cur);
    }
    return cur;
  };

  const run = async (accion: string, fn: () => Promise<void>) => {
    setBusy(accion);
    setMsg(null);
    setCampos({});
    try {
      await fn();
    } catch (e) {
      mostrarErrores(e);
    } finally {
      setBusy(null);
    }
  };

  const nuevo = !serverRef.current;
  /** Después de crear el borrador, la pantalla pasa a ser la de ese id (recargar o reintentar sigue sobre él). */
  const aSuEdicion = (v: Vacante, paso: Step, extra = "") => router.replace(`/recruiter/vacancies/${v.id}/edit?paso=${paso}${extra}`);
  const continuar = () =>
    run("continuar", async () => {
      const v = await persist();
      const sig = Math.min(5, step + 1) as Step;
      if (nuevo) return aSuEdicion(v, sig);
      setStep(sig);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  const guardarBorrador = () =>
    run("borrador", async () => {
      const v = await persist();
      router.push(`/recruiter/vacancies?guardada=${v.id}`);
    });
  const guardarCambios = () =>
    run("cambios", async () => {
      const v = await persist();
      router.push(`/recruiter/vacancies/${v.id}?guardada=1`);
    });
  const publicar = () =>
    run("publicar", async () => {
      const v = await persist();
      try {
        await api<Vacante>(`/reclutador/vacantes/${v.id}/publicar`, { method: "POST" });
      } catch (e) {
        if (nuevo) return aSuEdicion(v, 5, "&publicar=1");
        throw e;
      }
      router.push(`/recruiter/vacancies/success?id=${v.id}`);
    });
  const duplicar = () =>
    run("duplicar", async () => {
      const v = await api<Vacante>(`/reclutador/vacantes/${server!.id}/duplicar`, { method: "POST" });
      router.push(`/recruiter/vacancies/${v.id}/edit`);
    });

  const faltan = server?.faltan_para_publicar ?? [];
  const pasoActual = STEPS[step - 1];
  const volver = server ? `/recruiter/vacancies/${server.id}` : "/recruiter/vacancies";
  const linkBtn: CSSProperties = { border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, color: C.ink, cursor: "pointer" };

  return (
    <main className="page-sheet m-pad vf-grid" style={{ ...sheet, padding: "40px 40px 56px" }}>
      <style>{CSS}</style>

      {/* Izquierda: el formulario */}
      <div style={{ minWidth: 0 }}>
        <div style={{ marginBottom: 28 }}>
          <Link href={volver} className="pv-link-btn" style={{ fontSize: 13, color: C.muted, textDecoration: "none" }}>
            ← {server && !borrador ? "Volver a la vacante" : "Mis vacantes"}
          </Link>
          <p style={{ margin: "10px 0 0", fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: C.muted }}>
            {!server ? `Publicar vacante · Paso ${step} de 5` : borrador ? `Borrador · Paso ${step} de 5` : estado === "cerrada" ? "Vacante cerrada" : "Editando vacante publicada"}
          </p>
          <p style={{ margin: "4px 0 0", fontSize: 32, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.1, overflowWrap: "anywhere" }}>{f.titulo.trim() || "Sin título"}</p>
        </div>

        {estado === "cerrada" ? (
          <Notice tone="warn" title="Esta vacante está cerrada" action={<Btn small onClick={duplicar} disabled={!!busy}>Duplicar</Btn>}>
            Una vacante cerrada ya no se cambia. Para volver a abrirla, duplícala: se crea un borrador con los mismos datos.
          </Notice>
        ) : (
          <>
            {!verificada && borrador && (
              <div style={{ marginBottom: 24 }}>
                <Notice tone="warn" title="Tu empresa está en revisión: todavía no puedes publicar">
                  Puedes llenar y guardar este borrador. Lo publicas en cuanto Scout verifique tu empresa.
                </Notice>
              </div>
            )}

            {/* Pasos: círculos con ✓ (listos), lima (el actual) y rojo si el backend marcó algo ahí */}
            <ol aria-label="Pasos" className="vf-steps" style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {STEPS.map((st, i) => {
                const k = (i + 1) as Step;
                const current = k === step;
                const done = k < step;
                const conError = Object.entries(campos).some(([c, m]) => m && pasoDe(c) === k);
                return (
                  <li key={st.title} style={{ position: "relative" }} aria-current={current ? "step" : undefined}>
                    {i < STEPS.length - 1 && <span aria-hidden style={{ position: "absolute", left: 32, right: 0, top: 15, height: 1, background: done ? C.ink : "#d4d4cd" }} />}
                    <button type="button" onClick={() => setStep(k)} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", cursor: "pointer", textAlign: "left", display: "flex", flexDirection: "column", gap: 10 }}>
                      <span style={{ position: "relative", width: 32, height: 32, boxSizing: "border-box", borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, background: conError ? "#fdecea" : done ? C.ink : current ? C.lime : "transparent", color: conError ? C.red : done ? C.off : current ? C.ink : "#a3a39d", border: conError ? `1.5px solid ${C.red}` : done || current ? "none" : "1px solid #d4d4cd", transition: "background 200ms, color 200ms" }}>
                        {conError ? "!" : done ? "✓" : k}
                      </span>
                      <span className="vf-st" style={{ fontSize: 13, fontWeight: current ? 600 : 400, color: conError ? C.red : current || done ? C.ink : "#8a8a84" }}>{st.title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>

            <div key={step} className="fade">
              <h1 style={{ margin: "40px 0 0", fontSize: 28, fontWeight: 800, letterSpacing: "-0.035em" }}>{pasoActual.title}</h1>
              <p style={{ margin: "6px 0 28px", fontSize: 14, color: C.muted }}>{pasoActual.desc}</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                {step === 1 && <Paso1 f={f} set={set} err={err} />}
                {step === 2 && <Paso2 f={f} set={set} err={err} />}
                {step === 3 && <Paso3 f={f} set={set} err={err} tipoNueva={tipoNueva} setTipoNueva={setTipoNueva} />}
                {step === 4 && <Paso4 f={f} set={set} err={err} id={server?.id} />}
                {step === 5 && <Paso5 f={f} set={set} err={err} bloqueadas={bloqueadas} />}
              </div>
            </div>

            {msg && (
              <div role="alert" style={{ marginTop: 24 }}>
                <Notice tone={msg.tone}>{msg.text}</Notice>
              </div>
            )}
            {borrador && faltan.length > 0 && step === 5 && !msg && (
              <div style={{ marginTop: 24 }}>
                <Notice tone="info">Para publicar falta: {faltan.map((c) => CAMPO_VACANTE[c] ?? c).join(", ")}.</Notice>
              </div>
            )}

            {/* Abajo: anterior · guardar · siguiente / publicar */}
            <div className="vf-bar" style={{ marginTop: 40, paddingTop: 24, borderTop: `1px solid ${C.border}`, display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 12 }}>
              <div>
                {step > 1 && (
                  <button type="button" className="pv-link-btn" onClick={() => setStep((x) => (x - 1) as Step)} disabled={!!busy} style={linkBtn}>
                    ← Anterior
                  </button>
                )}
              </div>
              {borrador ? (
                <button type="button" className="pv-link-btn" onClick={guardarBorrador} disabled={!!busy} style={{ ...linkBtn, fontSize: 13, color: C.muted }}>
                  {busy === "borrador" ? "Guardando…" : "Guardar borrador y salir"}
                </button>
              ) : (
                <Link href={volver} className="pv-link-btn" style={{ fontSize: 13, color: C.muted, textDecoration: "none" }}>
                  Descartar cambios
                </Link>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 14 }}>
                {borrador ? (
                  step < 5 ? (
                    <button type="button" onClick={continuar} disabled={!!busy} style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 0, background: C.ink, color: C.off, fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: busy ? "default" : "pointer" }}>
                      {busy === "continuar" ? "Guardando…" : "Siguiente →"}
                    </button>
                  ) : (
                    <button type="button" onClick={publicar} disabled={!!busy || !verificada} title={verificada ? undefined : "Tu empresa todavía está en revisión"} style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 24, background: C.ink, color: C.lime, fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: busy || !verificada ? "not-allowed" : "pointer", opacity: verificada ? 1 : 0.5 }}>
                      {busy === "publicar" ? "Publicando…" : "Publicar vacante"}
                    </button>
                  )
                ) : (
                  <>
                    {step < 5 && (
                      <button type="button" className="pv-link-btn" onClick={() => setStep((x) => (x + 1) as Step)} disabled={!!busy} style={{ ...linkBtn, padding: "0 6px" }}>
                        Siguiente →
                      </button>
                    )}
                    <button type="button" onClick={guardarCambios} disabled={!!busy} style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 24, background: C.ink, color: C.lime, fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: busy ? "default" : "pointer" }}>
                      {busy === "cambios" ? "Guardando…" : "Guardar cambios"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Derecha: el teléfono con la vista previa */}
      <aside className="vf-preview" aria-label="Vista previa en la app de estudiantes" style={{ position: "sticky", top: 24, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <PhonePreview f={f} step={step} empresa={s.empresa} />
        <p style={{ margin: 0, fontSize: 12, color: C.muted }}>{step === 5 ? "Lo que verá al aplicar" : "Así lo verán los estudiantes en Scout"}</p>
      </aside>
    </main>
  );
}

type PasoProps = { f: F; set: <K extends keyof F>(k: K, v: F[K]) => void; err: (...k: string[]) => string | undefined };

/* ─── Piezas del diseño original ─────────────────────────────────────────── */

const labelStyle: CSSProperties = { display: "block", margin: "0 0 8px", fontSize: 11, fontWeight: 400, letterSpacing: ".14em", textTransform: "uppercase", color: C.muted };
const helper: CSSProperties = { margin: "8px 0 0", fontSize: 11, color: C.muted, lineHeight: 1.45 };
const xBtn: CSSProperties = { border: 0, background: "transparent", padding: 0, width: 20, height: 20, fontSize: 16, lineHeight: 1, cursor: "pointer", color: "inherit", opacity: 0.6, flex: "none" };

/** Campo: etiqueta en mayúsculas pequeñas; abajo, el error del backend o la ayuda */
function Campo({ label, htmlFor, error, hint, children, style }: { label: string; htmlFor?: string; error?: string; hint?: ReactNode; children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ minWidth: 0, ...style }} className={error ? "ui-invalid" : undefined}>
      {htmlFor ? <label htmlFor={htmlFor} style={labelStyle}>{label}</label> : <span style={labelStyle}>{label}</span>}
      {children}
      {error ? <p role="alert" style={{ ...helper, fontSize: 12, color: C.red }}>{error}</p> : hint ? <p style={helper}>{hint}</p> : null}
    </div>
  );
}

function Toggle<T extends string>({ label, options, value, onChange, invalid }: { label: string; options: [T, string][]; value: T | null; onChange: (v: T) => void; invalid?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="m-wrap" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {options.map(([v, text]) => {
        const on = value === v;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            style={{ flex: "1 1 120px", height: 52, border: `1px solid ${on ? C.ink : invalid ? C.red : C.border}`, borderRadius: 6, background: on ? C.ink : "#fff", color: on ? C.off : C.ink, fontFamily: "inherit", fontSize: 14, fontWeight: on ? 600 : 400, cursor: "pointer", transition: "background 150ms, color 150ms" }}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

function DotsHandle({ color = "currentColor" }: { color?: string }) {
  return (
    <svg width="10" height="16" viewBox="0 0 10 16" fill={color} aria-hidden="true" style={{ flex: "none" }}>
      {[2, 8, 14].map((y) => (
        <g key={y}>
          <circle cx="2" cy={y} r="1.5" />
          <circle cx="8" cy={y} r="1.5" />
        </g>
      ))}
    </svg>
  );
}

function SelectArrow() {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", right: 14, top: 16, pointerEvents: "none" }}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

const bad = (x?: string): CSSProperties | undefined => (x ? { borderColor: C.red } : undefined);

/* ─── Paso 1 · Lo básico ─────────────────────────────────────────────────── */

function Paso1({ f, set, err }: PasoProps) {
  return (
    <>
      <Campo label="Título del puesto" htmlFor="vf-titulo" error={err("titulo")}>
        <input id="vf-titulo" className="pv-in" value={f.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ej. Practicante de Análisis de Datos" style={bad(err("titulo"))} />
      </Campo>
      <div className="vf-2">
        <Campo label="Área / Departamento" htmlFor="vf-depto" error={err("departamento")}>
          <input id="vf-depto" className="pv-in" value={f.departamento} onChange={(e) => set("departamento", e.target.value)} placeholder="Ej. Ingeniería de Software" style={bad(err("departamento"))} />
        </Campo>
        <Campo label="Área de interés" htmlFor="vf-area" error={err("area_interes_id")} hint="Con esto la vacante sale a quien le interesa esa área.">
          <CatalogPicker id="vf-area" catalogo="areas-interes" value={f.area} onChange={(v) => set("area", v)} placeholder="Busca un área" invalid={!!err("area_interes_id")} />
        </Campo>
      </div>
      <Campo label="Modalidad" error={err("modalidad")}>
        <Toggle label="Modalidad" options={Object.entries(MODALIDAD) as [Modalidad, string][]} value={f.modalidad} onChange={(v) => set("modalidad", v)} invalid={!!err("modalidad")} />
      </Campo>
      {f.modalidad !== "remoto" && (
        <div className="fade vf-2">
          <Campo label="Ciudad" htmlFor="vf-ciudad" error={err("ciudad_id")}>
            <CatalogPicker id="vf-ciudad" catalogo="ciudades" value={f.ciudad} onChange={(v) => set("ciudad", v)} placeholder="Busca la ciudad" invalid={!!err("ciudad_id")} />
          </Campo>
          <Campo label="Colonia (opcional)" htmlFor="vf-colonia" error={err("colonia")}>
            <input id="vf-colonia" className="pv-in" value={f.colonia} onChange={(e) => set("colonia", e.target.value)} placeholder="Ej. Roma Norte" style={bad(err("colonia"))} />
          </Campo>
        </div>
      )}
      <Campo label="Tipo de puesto" error={err("tipo")}>
        <Toggle label="Tipo de puesto" options={Object.entries(TIPO_PUESTO) as [TipoPuesto, string][]} value={f.tipo} onChange={(v) => set("tipo", v)} invalid={!!err("tipo")} />
      </Campo>
      <div className="vf-hs" style={{ display: "grid", gridTemplateColumns: "200px minmax(0, 1fr)", gap: 16 }}>
        <Campo label="Horas por semana" htmlFor="vf-horas" error={err("horas_por_semana")}>
          <div style={{ position: "relative" }}>
            <input id="vf-horas" className="pv-in pv-num" type="number" inputMode="numeric" min={1} max={60} value={f.horas} onChange={(e) => set("horas", e.target.value)} placeholder="30" style={{ paddingRight: 90, ...bad(err("horas_por_semana")) }} />
            <span aria-hidden style={{ position: "absolute", right: 14, top: 14, fontSize: 13, color: C.muted, pointerEvents: "none", lineHeight: 1.2 }}>hrs/semana</span>
          </div>
        </Campo>
        <Campo label="Rango de sueldo · MXN/mes" error={err("sueldo_minimo", "sueldo_maximo")} hint={f.svisible ? "Obligatorio para publicar." : "Los estudiantes que valoran el sueldo podrían verte con menos compatibilidad."}>
          <div className="vf-2" style={{ gap: 10 }}>
            <input aria-label="Sueldo mínimo" className="pv-in pv-num" type="number" inputMode="numeric" required min={1} step={500} value={f.smin} onChange={(e) => set("smin", e.target.value)} placeholder="Mínimo" style={bad(err("sueldo_minimo"))} />
            <input aria-label="Sueldo máximo" className="pv-in pv-num" type="number" inputMode="numeric" required min={1} step={500} value={f.smax} onChange={(e) => set("smax", e.target.value)} placeholder="Máximo" style={bad(err("sueldo_maximo"))} />
          </div>
          <label style={{ marginTop: 10, display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
            <input type="checkbox" checked={!f.svisible} onChange={(e) => set("svisible", !e.target.checked)} style={{ position: "absolute", opacity: 0, width: 1, height: 1 }} />
            <span aria-hidden style={{ width: 16, height: 16, boxSizing: "border-box", borderRadius: 3, border: `1.5px solid ${!f.svisible ? C.forest : "#c9c9c3"}`, background: !f.svisible ? C.forest : "#fff", color: C.lime, fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {!f.svisible ? "✓" : ""}
            </span>
            No mostrar sueldo a estudiantes
          </label>
        </Campo>
      </div>
      <div className="vf-hs" style={{ display: "grid", gridTemplateColumns: "200px minmax(0, 1fr)", gap: 16 }}>
        <Campo label="Duración" htmlFor="vf-duracion" error={err("duracion_meses")}>
          <div style={{ position: "relative" }}>
            <select id="vf-duracion" className="pv-in" value={f.duracion} onChange={(e) => set("duracion", e.target.value)} style={bad(err("duracion_meses"))}>
              <option value="">Sin definir</option>
              {Array.from(new Set([1, 2, 3, 4, 6, 9, 12, 18, 24, ...(f.duracion ? [Number(f.duracion)] : [])]))
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={String(m)}>{m} {m === 1 ? "mes" : "meses"}</option>
                ))}
            </select>
            <SelectArrow />
          </div>
        </Campo>
        <Campo label="Fecha de inicio" htmlFor="vf-inicio" error={err("fecha_inicio")}>
          <input id="vf-inicio" className="pv-in" type="date" value={f.inicio} onChange={(e) => set("inicio", e.target.value)} style={bad(err("fecha_inicio"))} />
        </Campo>
      </div>
      <Campo label="Fecha límite de aplicación" htmlFor="vf-limite" error={err("fecha_limite")} hint="Hora de la Ciudad de México.">
        <input id="vf-limite" className="pv-in" type="date" min={hoyMx()} value={f.limite} onChange={(e) => set("limite", e.target.value)} style={bad(err("fecha_limite"))} />
      </Campo>
    </>
  );
}

/* ─── Paso 2 · El candidato ──────────────────────────────────────────────── */

function Paso2({ f, set, err }: PasoProps) {
  const stepBtn: CSSProperties = { width: 36, height: 44, border: 0, background: "#fff", fontFamily: "inherit", fontSize: 18, color: C.ink, cursor: "pointer" };
  // Los imprescindibles que de verdad cuentan (con algo que pedir)
  const activos = [f.semImp && f.semestre !== null, f.promImp && f.promedio.trim() !== "", f.soloCarreras && f.carreras.length > 0, f.soloUnis && f.universidades.length > 0].filter(Boolean).length;
  const ayuda = (on: boolean, vacio: boolean, que: string) =>
    on ? (vacio ? `Agrega ${que} para que cuente.` : "Si lo activas, solo verán esta vacante quienes cumplan.") : "Solo informativo: se muestra en la vacante, pero no cambia la compatibilidad.";
  return (
    <>
      <Campo label="Candidato ideal" htmlFor="vf-ideal" error={err("candidato_ideal")}>
        <textarea id="vf-ideal" className="pv-in" rows={3} value={f.ideal} onChange={(e) => set("ideal", e.target.value)} placeholder="Ej. Buscamos a alguien curioso, con ganas de aprender y experiencia básica en Python" style={bad(err("candidato_ideal"))} />
      </Campo>
      <div role="status" aria-live="polite" style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <span style={labelStyle}>Requisitos imprescindibles · {activos}</span>
        {/* TODO(decisión 2.2): ¿más de 3 debería impedir publicar? Hoy sólo avisa. */}
        {activos > 3 && <span style={{ fontSize: 12, color: "#8a5d00" }}>Más de 3 requisitos imprescindibles reduce mucho tus candidatos.</span>}
      </div>
      <div className="vf-2">
        <Campo label="Semestre mínimo" error={err("semestre_minimo", "semestre_minimo_imprescindible")} hint={ayuda(f.semImp, f.semestre === null, "un semestre")}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <div style={{ display: "inline-flex", border: `1px solid ${C.border}`, borderRadius: 6, overflow: "hidden" }}>
              <button type="button" aria-label="Menos" onClick={() => set("semestre", f.semestre && f.semestre > 1 ? f.semestre - 1 : null)} disabled={f.semestre === null} style={{ ...stepBtn, opacity: f.semestre === null ? 0.35 : 1 }}>−</button>
              <span aria-live="polite" style={{ minWidth: 110, height: 44, boxSizing: "border-box", borderLeft: `1px solid ${C.border}`, borderRight: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 400, background: "#fff" }}>
                {f.semestre ? `${f.semestre}.º semestre` : "Cualquiera"}
              </span>
              <button type="button" aria-label="Más" onClick={() => set("semestre", Math.min(12, (f.semestre ?? 0) + 1))} disabled={(f.semestre ?? 0) >= 12} style={{ ...stepBtn, opacity: (f.semestre ?? 0) >= 12 ? 0.35 : 1 }}>+</button>
            </div>
            <Imprescindible label="Semestre mínimo imprescindible" on={f.semImp} onChange={(v) => set("semImp", v)} />
          </div>
        </Campo>
        <Campo label="Promedio mínimo" htmlFor="vf-promedio" error={err("promedio_minimo", "promedio_minimo_imprescindible")} hint={ayuda(f.promImp, f.promedio.trim() === "", "un promedio")}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <input id="vf-promedio" className="pv-in pv-num" type="number" inputMode="decimal" min={0} max={10} step={0.1} value={f.promedio} onChange={(e) => set("promedio", e.target.value)} placeholder="Ej. 8.5" style={{ width: 110, ...bad(err("promedio_minimo")) }} />
            <Imprescindible label="Promedio mínimo imprescindible" on={f.promImp} onChange={(v) => set("promImp", v)} />
          </div>
        </Campo>
      </div>
      <Campo label="Universidades preferidas" htmlFor="vf-unis" error={err("universidades", "solo_universidades_preferidas")} hint={<>{ayuda(f.soloUnis, f.universidades.length === 0, "al menos una universidad")} Dejar vacío para aceptar cualquier universidad; por ahora sólo Scout puede agregar universidades.</>}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <CatalogPicker id="vf-unis" catalogo="universidades" multiple max={30} value={f.universidades} onChange={(v) => set("universidades", v)} placeholder="Busca una universidad o sus siglas" invalid={!!err("universidades")} />
          </div>
          <Imprescindible label="Universidades imprescindibles" on={f.soloUnis} onChange={(v) => set("soloUnis", v)} />
        </div>
      </Campo>
      <Campo label="Carreras preferidas" htmlFor="vf-carreras" error={err("carreras", "solo_carreras_preferidas")} hint={<>{ayuda(f.soloCarreras, f.carreras.length === 0, "al menos una carrera")} Dejar vacío para aceptar cualquier carrera.</>}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <CatalogPicker id="vf-carreras" catalogo="carreras" multiple max={30} value={f.carreras} onChange={(v) => set("carreras", v)} placeholder="Busca una carrera" invalid={!!err("carreras")} />
          </div>
          <Imprescindible label="Carreras imprescindibles" on={f.soloCarreras} onChange={(v) => set("soloCarreras", v)} />
        </div>
      </Campo>
    </>
  );
}

/** Interruptor «IMPRESCINDIBLE» (role=switch): forest con perilla lima cuando está activo. */
function Imprescindible({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      style={{ display: "inline-flex", alignItems: "center", gap: 8, border: 0, background: "transparent", padding: 0, cursor: "pointer", fontFamily: "inherit", flex: "none" }}>
      <span aria-hidden style={{ width: 34, height: 20, borderRadius: 999, background: on ? C.forest : "#d6d6d0", position: "relative", transition: "background 150ms" }}>
        <span style={{ position: "absolute", top: 2, left: on ? 16 : 2, width: 16, height: 16, borderRadius: 999, background: on ? C.lime : "#fff", transition: "left 150ms cubic-bezier(.2,.8,.2,1)" }} />
      </span>
      <span style={{ fontSize: 11, fontWeight: on ? 800 : 400, letterSpacing: ".14em", textTransform: "uppercase", color: on ? C.ink : C.muted }}>Imprescindible</span>
    </button>
  );
}

/* ─── Paso 3 · Habilidades: dos columnas que se ordenan arrastrando ──────── */

const NIVELES: [NivelHabilidad, string][] = [["basico", "Básico"], ["conoce", "Intermedio"], ["domina", "Avanzado"]];

function Paso3({ f, set, err, tipoNueva, setTipoNueva }: PasoProps & { tipoNueva: "tecnica" | "blanda"; setTipoNueva: (t: "tecnica" | "blanda") => void }) {
  const proponer = async (nombre: string): Promise<Opcion> => {
    const h = await api<{ id: number; nombre: string; aprobada: boolean }>("/catalogos/habilidades", { method: "POST", body: { nombre, tipo: tipoNueva } });
    return { id: h.id, nombre: h.nombre, detalle: h.aprobada ? undefined : "propuesta, en revisión" };
  };
  const listas = { necesarias: f.necesarias, suman: f.suman };
  type L = keyof typeof listas;
  const sort = useSortable<L>({
    lists: { necesarias: f.necesarias.map((h) => String(h.id)), suman: f.suman.map((h) => String(h.id)) },
    axis: "xy",
    gap: 6,
    onDrop: (from, fi, to, ti) => {
      const a = [...listas[from]];
      const [item] = a.splice(fi, 1);
      if (from === to) {
        a.splice(ti, 0, item);
        set(from, a);
      } else {
        const b = [...listas[to]];
        b.splice(ti, 0, item);
        set(from, a);
        set(to, b);
      }
    },
  });
  const agregar = (lista: L) => (v: Opcion[]) => {
    const o = v[0];
    if (!o || [...f.necesarias, ...f.suman].some((h) => h.id === o.id)) return;
    set(lista, [...listas[lista], o]);
  };

  const columna = (lista: L) => {
    const dark = lista === "necesarias";
    const items = listas[lista];
    return (
      <div style={{ background: dark ? C.ink : C.off, color: dark ? C.off : C.ink, border: `1px solid ${dark ? C.ink : C.border}`, borderRadius: 10, padding: 20, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, letterSpacing: "-0.02em" }}>{dark ? "Indispensable" : "Deseable"}</h3>
          <span style={{ fontSize: 12, opacity: 0.6 }}>{items.length}</span>
        </div>
        <div style={{ marginTop: 14 }}>
          <CatalogPicker id={`vf-${lista}`} catalogo="habilidades" value={[]} onChange={agregar(lista)} placeholder="Agregar skill" onCreate={proponer} dark={dark} invalid={dark && !!err("habilidades")} />
        </div>
        <ul ref={sort.listRef(lista)} style={{ margin: "12px 0 0", padding: `0 0 ${sort.listPad(lista)}px`, listStyle: "none", display: "flex", flexDirection: "column", gap: 6, minHeight: 50, transition: "padding 200ms cubic-bezier(.2,.8,.2,1)" }}>
          {items.map((h, i) => (
            <li
              key={h.id}
              ref={sort.itemRef(lista, String(h.id))}
              onPointerDown={(e) => sort.start(e, lista, i)}
              style={{ height: 44, boxSizing: "border-box", padding: "0 12px", borderRadius: 6, display: "flex", alignItems: "center", gap: 12, background: dark ? "#262626" : "#fff", border: `1px solid ${dark ? "#333" : C.border}`, cursor: "grab", touchAction: "none", userSelect: "none", ...sort.itemStyle(lista, i) }}
            >
              <DotsHandle color={dark ? "rgba(245,245,240,0.45)" : "#a3a39d"} />
              <span style={{ fontSize: 11, opacity: 0.6, width: 16, fontVariantNumeric: "tabular-nums" }}>{String(sort.projected(lista, i) + 1).padStart(2, "0")}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {h.nombre}
                {h.detalle && <span style={{ fontWeight: 400, opacity: 0.6 }}> · {h.detalle}</span>}
              </span>
              <select
                aria-label={`Nivel que pides de ${h.nombre}`}
                className="pv-qtype"
                value={f.niveles[h.id] ?? "basico"}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => set("niveles", { ...f.niveles, [h.id]: e.target.value as NivelHabilidad })}
                style={{ color: "inherit", opacity: 0.8, borderBottomColor: dark ? "rgba(245,245,240,0.3)" : undefined, flex: "none" }}
              >
                {NIVELES.map(([v, l]) => (
                  <option key={v} value={v} style={{ color: C.ink }}>{l}</option>
                ))}
              </select>
              <button type="button" aria-label={`Quitar ${h.nombre}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => set(lista, items.filter((x) => x.id !== h.id))} style={xBtn}>
                ×
              </button>
            </li>
          ))}
          {items.length === 0 && !sort.drag && (
            <li style={{ height: 44, borderRadius: 6, border: `1px dashed ${dark ? "rgba(245,245,240,0.25)" : "#c9c9c3"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, opacity: 0.6 }}>Sin skills todavía</li>
          )}
        </ul>
        <p style={{ ...helper, color: dark ? "rgba(245,245,240,0.55)" : C.muted, marginTop: 12 }}>Arrastra para ordenar por importancia (o de una columna a la otra). Elige el nivel que pides de cada una.</p>
      </div>
    );
  };

  return (
    <>
      {err("habilidades") && <p role="alert" style={{ margin: 0, fontSize: 12, color: C.red }}>{err("habilidades")}</p>}
      <div className="vf-2" style={{ gap: 24, alignItems: "start" }}>
        {columna("necesarias")}
        {columna("suman")}
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={labelStyle}>Si agregas una habilidad que no está en la lista, es</legend>
        <Toggle label="Tipo de habilidad nueva" options={[["tecnica", "Técnica"], ["blanda", "Blanda"]]} value={tipoNueva} onChange={setTipoNueva} />
        <p style={helper}>Las habilidades nuevas las revisa Scout; mientras, sólo las ve tu empresa.</p>
      </fieldset>
    </>
  );
}

/* ─── Paso 4 · La vacante ────────────────────────────────────────────────── */

function Paso4({ f, set, err, id }: PasoProps & { id?: number }) {
  // «Reusar de otra vacante»: la vida aquí que escribiste en tus otras vacantes
  const [otras, setOtras] = useState<{ id: number; titulo: string; cultura: string }[]>([]);
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    apiAll<{ id: number; titulo: string; cultura: string | null }>("/reclutador/vacantes")
      .then((vs) => setOtras(vs.filter((v) => v.id !== id && v.cultura?.trim()).map((v) => ({ id: v.id, titulo: v.titulo, cultura: v.cultura!.trim() }))))
      .catch(() => setOtras([]));
  }, [id]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);
  return (
    <>
      <Campo label="Descripción" htmlFor="vf-desc" error={err("descripcion")}>
        <textarea id="vf-desc" className="pv-in" rows={4} value={f.descripcion} onChange={(e) => set("descripcion", e.target.value)} placeholder="De qué trata el puesto, en dos o tres frases." style={bad(err("descripcion"))} />
      </Campo>
      <Campo label="Responsabilidades" htmlFor="vf-resp" error={err("responsabilidades")} hint="Una por línea">
        <textarea id="vf-resp" className="pv-in" rows={4} value={f.responsabilidades} onChange={(e) => set("responsabilidades", e.target.value)} placeholder="Ej. Apoyar al equipo de datos en la limpieza y visualización de datasets…" style={bad(err("responsabilidades"))} />
      </Campo>
      <Campo label="Beneficios · uno por línea" htmlFor="vf-benef" error={err("beneficios")}>
        <textarea id="vf-benef" className="pv-in" rows={4} value={f.beneficios} onChange={(e) => set("beneficios", e.target.value)} placeholder="Ej. Apoyo para transporte" style={bad(err("beneficios"))} />
      </Campo>

      <div style={{ background: "#f0ece0", borderRadius: 10, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, letterSpacing: "-0.02em" }}>Así es la vida aquí</h3>
          <span style={{ background: "#e6f4d6", color: C.dark, padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>Prellenado desde tu Perfil de empresa · puedes editarlo para esta vacante</span>
        </div>
        <Campo label="Cultura de la empresa" htmlFor="vf-cultura" error={err("cultura")}>
          <textarea id="vf-cultura" className="pv-in" rows={4} value={f.cultura} onChange={(e) => set("cultura", e.target.value)} placeholder="Cómo es un día normal, cómo trabaja el equipo, qué celebran." style={bad(err("cultura"))} />
        </Campo>
        {otras.length > 0 && (
          <div ref={ref} style={{ position: "relative", alignSelf: "flex-start" }}>
            <button type="button" className="pv-link-btn" aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto((o) => !o)} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: C.forest, cursor: "pointer" }}>
              Reusar de otra vacante →
            </button>
            {abierto && (
              <div role="menu" className="fade" style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 20, minWidth: 280, background: "#fff", border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: "0 12px 32px rgba(0,0,0,0.12)", padding: 6 }}>
                {otras.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="menuitem"
                    className="ui-opt"
                    onClick={() => {
                      set("cultura", v.cultura);
                      setAbierto(false);
                    }}
                    style={{ display: "block", width: "100%", textAlign: "left", border: 0, background: "transparent", borderRadius: 6, padding: "10px 12px", fontFamily: "inherit", cursor: "pointer" }}
                  >
                    <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: C.ink }}>{v.titulo}</span>
                    <span style={{ display: "block", marginTop: 2, fontSize: 12, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 360 }}>{v.cultura}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

/* ─── Paso 5 · Documentos y preguntas ────────────────────────────────────── */

function Paso5({ f, set, err, bloqueadas }: PasoProps & { bloqueadas: boolean }) {
  const upd = (k: string, patch: Partial<Q>) => set("preguntas", f.preguntas.map((q) => (q.key === k ? { ...q, ...patch } : q)));
  const docs = (Object.keys(DOCUMENTO) as TipoDocumento[]).filter((d) => d !== "cv");
  const qSort = useSortable<"q">({
    lists: { q: f.preguntas.map((q) => q.key) },
    axis: "y",
    gap: 12,
    onDrop: (_a, fi, _b, ti) => {
      const qs = [...f.preguntas];
      const [item] = qs.splice(fi, 1);
      qs.splice(ti, 0, item);
      set("preguntas", qs);
    },
  });
  const docBtn = (label: string, on: boolean, onClick?: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={on}
      disabled={!onClick || bloqueadas}
      onClick={onClick}
      style={{ height: 36, padding: "0 14px", borderRadius: 18, border: `1px solid ${on ? C.forest : "#d6d6cf"}`, background: on ? C.forest : "#fff", color: on ? C.lime : C.ink, fontFamily: "inherit", fontSize: 13, fontWeight: on ? 700 : 400, cursor: !onClick || bloqueadas ? "default" : "pointer", transition: "background 150ms, color 150ms" }}
    >
      {label}
    </button>
  );
  const puedeAgregar = f.preguntas.length < 5 && !bloqueadas;
  return (
    <>
      {bloqueadas && <Notice tone="warn">Alguien ya aplicó a esta vacante: ya no se pueden cambiar las preguntas ni los documentos que pide.</Notice>}
      <div style={{ background: "#f0ece0", borderRadius: 10, padding: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, letterSpacing: "-0.02em" }}>Documentos que pedirás</h3>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: C.muted }}>Los estudiantes subirán exactamente estos al postularse.</p>
        {err("documentos") && <p role="alert" style={{ margin: "6px 0 0", fontSize: 12, color: C.red }}>{err("documentos")}</p>}
        <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 8 }}>
          {docBtn("CV · siempre", true)}
          {docs.map((d) => docBtn(DOCUMENTO[d], f.documentos.includes(d), () => set("documentos", f.documentos.includes(d) ? f.documentos.filter((x) => x !== d) : [...f.documentos, d])))}
        </div>
      </div>

      <div>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
          <span style={{ ...labelStyle, margin: 0 }}>Preguntas para el candidato</span>
          <span style={{ fontSize: 12, color: C.muted }}>{f.preguntas.length} de 5</span>
        </div>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
          Los estudiantes ven las preguntas hasta que aplican, no en la ficha de la vacante. Marca «Obligatoria» en las que no pueden dejar en blanco.
        </p>
        {err("preguntas") && <p role="alert" style={{ margin: "0 0 8px", fontSize: 12, color: C.red }}>{err("preguntas")}</p>}
        <ol ref={qSort.listRef("q")} style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 12 }}>
          {f.preguntas.map((q, i) => (
            <li key={q.key} ref={qSort.itemRef("q", q.key)} style={{ background: "#fff", border: `1px solid ${err(`preguntas.${i}`) ? C.red : C.border}`, borderRadius: 8, padding: 20, display: "grid", gridTemplateColumns: "16px 1fr auto", gap: 14, alignItems: "start", ...qSort.itemStyle("q", i, false) }}>
              <span role="button" aria-label={`Mover pregunta ${i + 1}`} onPointerDown={(e) => !bloqueadas && qSort.start(e, "q", i)} style={{ paddingTop: 14, cursor: bloqueadas ? "default" : "grab", touchAction: "none", color: "#a3a39d", display: "flex", justifyContent: "center", opacity: bloqueadas ? 0.4 : 1 }}>
                <DotsHandle />
              </span>
              <div style={{ minWidth: 0 }}>
                <input aria-label={`Pregunta ${i + 1}`} className="pv-in" disabled={bloqueadas} value={q.texto} onChange={(e) => upd(q.key, { texto: e.target.value })} placeholder="Ej. ¿Qué proyecto académico te ha retado más?" />
                <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
                  <span style={{ position: "relative", display: "inline-block" }}>
                    <select aria-label={`Tipo de respuesta de la pregunta ${i + 1}`} className="pv-qtype" disabled={bloqueadas} value={q.tipo} onChange={(e) => upd(q.key, { tipo: e.target.value as TipoPregunta, opciones: e.target.value === "opcion_multiple" ? (q.opciones.length ? q.opciones : ["", ""]) : [] })}>
                      <option value="texto_libre">Texto libre</option>
                      <option value="si_no">Sí / No</option>
                      <option value="opcion_multiple">Opción múltiple</option>
                    </select>
                    <span aria-hidden style={{ position: "absolute", right: 2, top: 4, fontSize: 12, color: C.muted, pointerEvents: "none" }}>▾</span>
                  </span>
                  <label title="Si está marcada, el estudiante no puede enviar su postulación sin responderla." style={{ fontSize: 13, color: C.muted, display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <input type="checkbox" disabled={bloqueadas} checked={q.obligatoria} onChange={(e) => upd(q.key, { obligatoria: e.target.checked, privada: false })} /> Obligatoria
                  </label>
                </div>
                {q.tipo === "opcion_multiple" && (
                  <div className="fade" style={{ marginTop: 14, borderLeft: `2px solid ${C.border}`, paddingLeft: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                    {q.opciones.map((o, j) => (
                      <div key={j} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ flex: "none" }}><circle cx="7" cy="7" r="6" fill="none" stroke="#c9c9c3" strokeWidth="1.5" /></svg>
                        <input aria-label={`Opción ${j + 1} de la pregunta ${i + 1}`} className="pv-in" disabled={bloqueadas} style={{ height: 38 }} value={o} onChange={(e) => upd(q.key, { opciones: q.opciones.map((x, k) => (k === j ? e.target.value : x)) })} placeholder={`Opción ${j + 1}`} />
                        {q.opciones.length > 2 && !bloqueadas && (
                          <button type="button" aria-label={`Quitar opción ${j + 1}`} onClick={() => upd(q.key, { opciones: q.opciones.filter((_, k) => k !== j) })} style={{ ...xBtn, color: C.muted }}>×</button>
                        )}
                      </div>
                    ))}
                    {q.opciones.length < 10 && !bloqueadas && (
                      <button type="button" onClick={() => upd(q.key, { opciones: [...q.opciones, ""] })} style={{ alignSelf: "flex-start", border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: C.forest, cursor: "pointer" }}>
                        + Agregar opción
                      </button>
                    )}
                  </div>
                )}
                {err(`preguntas.${i}`) && <p role="alert" style={{ margin: "6px 0 0", fontSize: 12, color: C.red }}>{err(`preguntas.${i}`)}</p>}
              </div>
              {!bloqueadas && (
                <button type="button" aria-label={`Eliminar pregunta ${i + 1}`} onClick={() => set("preguntas", f.preguntas.filter((x) => x.key !== q.key))} style={{ ...xBtn, color: C.muted, fontSize: 18, marginTop: 10 }}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ol>
        <button
          type="button"
          disabled={!puedeAgregar}
          onClick={() => set("preguntas", [...f.preguntas, nuevaQ()])}
          style={{ marginTop: 12, width: "100%", height: 48, border: "1px dashed #c9c9c3", borderRadius: 8, background: "transparent", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: puedeAgregar ? C.ink : "#a3a39d", cursor: puedeAgregar ? "pointer" : "not-allowed" }}
        >
          + Agregar pregunta
        </button>
        <p style={{ margin: "14px 0 0", fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
          Las respuestas son visibles para todos los reclutadores de tu empresa. Si no agregas preguntas, los candidatos sólo enviarán su perfil y documentos.
        </p>
      </div>
    </>
  );
}

/* ─── Vista previa en el teléfono (diseño original, con los datos reales) ── */

function FitTitle({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = 58;
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth + 1 && size > 28) {
        size -= 2;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    document.fonts?.ready.then(fit);
  }, [text]);
  const empty = !text.trim();
  return (
    <div ref={ref} style={{ width: "128%", transform: "scaleX(0.78)", transformOrigin: "0 0", fontSize: 58, fontWeight: 800, lineHeight: 0.86, letterSpacing: "-0.035em", textTransform: "uppercase", color: empty ? "rgba(245,245,240,0.3)" : C.off, wordBreak: "normal", overflowWrap: "normal" }}>
      {empty ? "Título del puesto" : text}
    </div>
  );
}

/** Valor de un recuadro del teléfono: 24px, y más chico (hasta 14px) si no cabe en una línea. */
function FitLine({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = 24;
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth + 1 && size > 14) {
        size -= 1;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    document.fonts?.ready.then(fit);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);
  return (
    <p ref={ref} style={{ margin: "8px 0 0", fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1, overflow: "hidden", whiteSpace: "nowrap" }}>
      {text}
    </p>
  );
}

const phLabel: CSSProperties = { margin: "28px 0 10px", fontSize: 11, letterSpacing: ".16em", textTransform: "uppercase", color: "#b8c7b9" };

function NumberedList({ items }: { items: string[] }) {
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 12 }}>
      {items.map((t, i) => (
        <li key={`${i}-${t}`} style={{ display: "grid", gridTemplateColumns: "36px 1fr", gap: 8, alignItems: "baseline" }}>
          <span style={{ fontSize: 22, fontWeight: 800, color: C.lime, letterSpacing: "-0.03em" }}>{String(i + 1).padStart(2, "0")}</span>
          <span style={{ fontSize: 15, lineHeight: 1.45 }}>{t}</span>
        </li>
      ))}
    </ol>
  );
}

type EmpresaPreview = { nombre: string; logo_url: string | null; descripcion: string | null; industria: string | null; tamano: string | null; estado_verificacion: string };

function PhonePreview({ f, step, empresa }: { f: F; step: Step; empresa: EmpresaPreview }) {
  const verificada = empresa.estado_verificacion === "verificada";
  const meta = [f.departamento.trim() || f.area[0]?.nombre, f.modalidad ? MODALIDAD[f.modalidad] : null, f.tipo ? TIPO_PUESTO[f.tipo] : null, f.horas && `${f.horas} hrs/semana`].filter(Boolean).join(" · ");
  const lugar = f.modalidad === "remoto" ? "Remoto" : [f.colonia.trim(), f.ciudad[0]?.nombre].filter(Boolean).join(", ");
  const pago = f.svisible ? sueldoCorto(f.smin || null, f.smax || null) : "No visible";
  const preguntas = f.preguntas.filter((q) => q.texto.trim());
  const tiles = [
    { label: "Sueldo", value: pago || "—", sub: pago && f.svisible ? "MXN / mes" : "" },
    { label: "Horas", value: f.horas ? `${f.horas} h` : "—", sub: "por semana" },
    { label: "Modalidad", value: f.modalidad ? MODALIDAD[f.modalidad] : "—", sub: f.modalidad === "remoto" ? "" : (f.ciudad[0]?.nombre ?? "") },
    { label: "Cierra", value: f.limite ? fecha(f.limite) : "—", sub: "fecha límite" },
  ];
  const pill = (t: string, strong: boolean) => (
    <li key={t} style={{ padding: "6px 10px", borderRadius: 6, fontSize: 13, fontWeight: strong ? 600 : 400, background: strong ? C.lime : "rgba(245,245,240,0.08)", color: strong ? C.ink : C.off }}>{t}</li>
  );

  return (
    <div style={{ width: 410, height: 820, borderRadius: 46, background: C.ink, padding: 10, boxSizing: "border-box", boxShadow: "0 24px 56px rgba(0,0,0,0.22)", flex: "none" }}>
      <div style={{ position: "relative", width: 390, height: 800, borderRadius: 36, overflow: "hidden", background: C.forest, color: C.off, display: "flex", flexDirection: "column" }}>
        <div aria-hidden style={{ height: 28, flex: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ width: 40, height: 5, borderRadius: 3, background: "rgba(245,245,240,0.35)" }} />
        </div>

        <div className="pv-phone-scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "8px 20px 140px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span aria-hidden style={{ width: 36, height: 36, borderRadius: 10, background: C.off, color: C.forest, fontSize: 15, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flex: "none", overflow: "hidden" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {empresa.logo_url ? <img src={empresa.logo_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : iniciales(empresa.nombre)}
            </span>
            <span style={{ fontSize: 14, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 }}>{empresa.nombre}</span>
            <span style={{ marginLeft: "auto", padding: "4px 10px", borderRadius: 999, background: "rgba(171,235,104,0.15)", color: C.lime, fontSize: 12, fontWeight: 600 }}>— match</span>
          </div>

          <div style={{ marginTop: 22 }}>
            <FitTitle text={f.titulo} />
          </div>

          {verificada ? (
            <p style={{ margin: "16px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 600, color: C.lime }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
              Empresa verificada
            </p>
          ) : (
            <p style={{ margin: "16px 0 0", display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, color: "#b8c7b9" }}>
              <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: C.amber }} />
              En revisión
            </p>
          )}
          {meta && <p style={{ margin: "8px 0 0", fontSize: 14, color: "#b8c7b9", lineHeight: 1.4 }}>{meta}</p>}
          {lugar && (
            <p style={{ margin: "4px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 14, color: "#b8c7b9" }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>
              {lugar}
            </p>
          )}

          {step === 5 ? (
            <>
              {/* Paso 5: lo que verá al aplicar (falla 22) */}
              <p style={phLabel}>Te pedirán</p>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 6 }}>{["CV", ...f.documentos.map((d) => DOCUMENTO[d])].map((d) => pill(d, d === "CV"))}</ul>
              <p style={phLabel}>Preguntas del reclutador</p>
              {preguntas.length === 0 ? (
                <p style={{ margin: 0, fontSize: 14, color: "rgba(245,245,240,0.4)" }}>Sin preguntas: sólo enviarán su perfil y documentos.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {preguntas.map((q, i) => (
                    <div key={q.key} style={{ padding: "14px 16px", borderRadius: 16, background: "#1a4a1e" }}>
                      <p style={{ margin: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>
                        {i + 1}. {q.texto} {!q.obligatoria ? <span style={{ fontWeight: 400, color: "#b8c7b9" }}>(opcional)</span> : null}
                      </p>
                      <p style={{ margin: "6px 0 0", fontSize: 13, color: "#b8c7b9" }}>
                        {q.tipo === "si_no" ? "Sí · No" : q.tipo === "opcion_multiple" ? q.opciones.filter((o) => o.trim()).join(" · ") || "Opciones" : "Respuesta escrita"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div style={{ marginTop: 20, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {tiles.map((t) => (
                  <div key={t.label} style={{ padding: "18px 16px", borderRadius: 16, background: "#1a4a1e", minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "#b8c7b9" }}>{t.label}</p>
                    <FitLine text={t.value} />
                    {t.sub && <p style={{ margin: "6px 0 0", fontSize: 12, color: "#b8c7b9", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.sub}</p>}
                  </div>
                ))}
              </div>
              {(f.duracion || f.inicio) && (
                <p style={{ margin: "12px 0 0", fontSize: 13, color: "#b8c7b9" }}>
                  {[f.duracion && `Duración: ${f.duracion} ${f.duracion === "1" ? "mes" : "meses"}`, f.inicio && `Inicia el ${fecha(f.inicio)}`].filter(Boolean).join(" · ")}
                </p>
              )}

              <p style={phLabel}>Tu postulación</p>
              <p style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em" }}>Aún no te postulas</p>
              <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                {["Te interesa", "Aplicaste", "Entrevista", "Oferta"].map((x) => (
                  <div key={x}>
                    <span style={{ display: "block", height: 4, borderRadius: 2, background: "rgba(245,245,240,0.15)" }} />
                    <span style={{ display: "block", marginTop: 6, fontSize: 11, color: "#b8c7b9" }}>{x}</span>
                  </div>
                ))}
              </div>
              <p style={{ margin: "14px 0 0", fontSize: 13, color: "#d4ddd4", lineHeight: 1.45 }}>
                Te pedirán: {["CV", ...f.documentos.map((d) => DOCUMENTO[d])].join(", ")}
                {preguntas.length > 0 && ` · ${preguntas.length} ${preguntas.length === 1 ? "pregunta" : "preguntas"} del reclutador`}
              </p>

              <p style={phLabel}>Descripción</p>
              {f.descripcion.trim() ? (
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{f.descripcion}</p>
              ) : (
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "rgba(245,245,240,0.4)" }}>Aquí aparecerá la descripción del puesto (paso 4).</p>
              )}

              {lineas(f.responsabilidades).length > 0 && (
                <>
                  <p style={phLabel}>Responsabilidades</p>
                  <NumberedList items={lineas(f.responsabilidades)} />
                </>
              )}

              {f.ideal.trim() && (
                <>
                  <p style={phLabel}>Buscamos a alguien</p>
                  <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55 }}>{f.ideal}</p>
                </>
              )}

              {lineas(f.beneficios).length > 0 && (
                <>
                  <p style={phLabel}>Beneficios</p>
                  <NumberedList items={lineas(f.beneficios)} />
                </>
              )}

              <p style={phLabel}>Para quién</p>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{f.semestre ? `Desde ${f.semestre}.º semestre` : "Cualquier semestre"}</p>
              {f.carreras.length > 0 && <p style={{ margin: "4px 0 0", fontSize: 14, color: "#d4ddd4", lineHeight: 1.45 }}>{f.carreras.map((c) => c.nombre).join(" · ")}</p>}
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "#b8c7b9", lineHeight: 1.45 }}>{f.universidades.length ? `Preferencia: ${f.universidades.map((u) => u.detalle || u.nombre).join(", ")}` : "Cualquier universidad"}</p>

              <p style={phLabel}>Sobre la empresa</p>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{empresa.nombre}</p>
              {empresa.descripcion && <p style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.55, color: "#d4ddd4" }}>{empresa.descripcion}</p>}
              <p style={{ margin: "6px 0 0", fontSize: 13, color: "#b8c7b9" }}>{[empresa.industria, empresa.tamano].filter(Boolean).join(" · ")}</p>

              {f.cultura.trim() && (
                <div style={{ marginTop: 24, background: "#1a4a1e", borderRadius: 12, padding: 20 }}>
                  <p style={{ ...phLabel, margin: "0 0 10px" }}>Así es la vida aquí</p>
                  <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{f.cultura}</p>
                </div>
              )}
            </>
          )}
        </div>

        <div aria-hidden style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "14px 20px 30px", background: C.forest, borderTop: "1px solid rgba(245,245,240,0.10)", display: "flex", alignItems: "center", gap: 12 }}>
          {step === 5 ? (
            <span style={{ flex: 1, height: 52, borderRadius: 16, background: C.lime, color: C.ink, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700 }}>Enviar postulación</span>
          ) : (
            <>
              <span style={{ height: 52, padding: "0 16px", border: `1.5px solid ${C.off}`, borderRadius: 16, display: "inline-flex", alignItems: "center", fontSize: 15, fontWeight: 600, boxSizing: "border-box" }}>Guardar</span>
              <span style={{ flex: 1, height: 52, borderRadius: 16, background: C.lime, color: C.ink, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700 }}>Me interesa</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
