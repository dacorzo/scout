"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, errorMessage, fieldErrors } from "@/lib/api";
import { useReady } from "@/lib/session";
import { CAMPO_VACANTE, DOCUMENTO, fecha, hoyMx, iniciales, lugarYTipo, MODALIDAD, sueldo, TIPO_PUESTO } from "@/lib/format";
import type { Modalidad, TipoDocumento, TipoPregunta, TipoPuesto, Vacante } from "@/lib/types";
import { Btn, C, CatalogPicker, ErrorBox, Field, inputStyle, Loading, Notice, type Opcion } from "@/components/ui";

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
  carreras: Opcion[];
  universidades: Opcion[];
  necesarias: Opcion[];
  suman: Opcion[];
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
    duracion: "", inicio: "", limite: "", ideal: "", semestre: null, carreras: [], universidades: [], necesarias: [], suman: [],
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
    habilidades: { habilidades: [...f.necesarias.map((h) => ({ habilidad_id: h.id, peso: "necesaria" })), ...f.suman.map((h) => ({ habilidad_id: h.id, peso: "suma_puntos" }))] },
    responsabilidades: { textos: lineas(f.responsabilidades) },
    beneficios: { textos: lineas(f.beneficios) },
    preguntas: {
      preguntas: f.preguntas
        .filter((q) => q.texto.trim())
        .map((q) => ({ texto: q.texto.trim(), tipo: q.tipo, privada: q.privada, obligatoria: q.privada ? false : q.obligatoria, opciones: q.tipo === "opcion_multiple" ? q.opciones.map((o) => o.trim()).filter(Boolean) : [] })),
    },
    "documentos-requeridos": { documentos: f.documentos },
  };
}

/** A qué paso pertenece cada campo que puede marcar el backend. */
function pasoDe(campo: string): Step {
  const c = campo.split(".")[0];
  if (["candidato_ideal", "semestre_minimo", "carreras", "universidades", "ids"].includes(c)) return 2;
  if (c === "habilidades") return 3;
  if (["descripcion", "responsabilidades", "beneficios", "cultura", "textos"].includes(c)) return 4;
  if (["preguntas", "documentos"].includes(c)) return 5;
  return 1;
}

const CSS = `
.vf-grid { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 40px; align-items: start; }
.vf-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.vf-ta { height: auto !important; padding: 10px 12px !important; line-height: 1.55; resize: vertical; }
.vf-steps { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
@media (max-width: 1100px) { .vf-grid { grid-template-columns: 1fr; } .vf-preview { display: none !important; } }
@media (max-width: 760px) {
  .vf-2 { grid-template-columns: 1fr; }
  .vf-steps { grid-template-columns: repeat(5, minmax(56px, 1fr)); overflow-x: auto; }
  .vf-steps span.vf-st { display: none; }
  .vf-bar { flex-wrap: wrap; }
}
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

  return (
    <div className="page-sheet m-pad" style={sheet}>
      <style>{CSS}</style>
      <div className="m-wrap" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginBottom: 20 }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: "0 0 8px", fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: C.muted }}>
            {!server ? "Publicar vacante" : borrador ? "Borrador" : estado === "cerrada" ? "Vacante cerrada" : "Editar vacante publicada"}
          </p>
          <h1 style={{ margin: 0, fontSize: "clamp(28px, 4.5vw, 38px)", fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05, overflowWrap: "anywhere" }}>{f.titulo.trim() || "Vacante nueva"}</h1>
        </div>
        <Btn kind="ghost" onClick={() => router.push(server ? `/recruiter/vacancies/${server.id}` : "/recruiter/vacancies")}>
          ← {server && !borrador ? "Volver a la vacante" : "Mis vacantes"}
        </Btn>
      </div>

      {estado === "cerrada" ? (
        <Notice tone="warn" title="Esta vacante está cerrada" action={<Btn small onClick={duplicar} disabled={!!busy}>Duplicar</Btn>}>
          Una vacante cerrada ya no se cambia. Para volver a abrirla, duplícala: se crea un borrador con los mismos datos.
        </Notice>
      ) : (
        <>
          {!verificada && borrador && (
            <div style={{ marginBottom: 16 }}>
              <Notice tone="warn" title="Tu empresa está en revisión: todavía no puedes publicar">
                Puedes llenar y guardar este borrador. Lo publicas en cuanto Scout verifique tu empresa.
              </Notice>
            </div>
          )}
          <ol aria-label="Pasos" className="vf-steps" style={{ margin: "0 0 24px", padding: 0, listStyle: "none" }}>
            {STEPS.map((st, i) => {
              const k = (i + 1) as Step;
              const conError = Object.entries(campos).some(([c, m]) => m && pasoDe(c) === k);
              return (
                <li key={st.title}>
                  <button
                    type="button"
                    onClick={() => setStep(k)}
                    aria-current={k === step ? "step" : undefined}
                    style={{ width: "100%", textAlign: "left", padding: "10px 0 0", border: 0, borderTop: `3px solid ${conError ? C.red : k <= step ? C.forest : C.border}`, background: "transparent", color: k === step ? C.ink : C.muted, cursor: "pointer" }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 700 }}>{k}</span> <span className="vf-st" style={{ fontSize: 13, fontWeight: k === step ? 700 : 400 }}>{st.title}</span>
                    {conError && <span style={{ color: C.red }}> •</span>}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="vf-grid">
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em" }}>{pasoActual.title}</h2>
              <p style={{ margin: "4px 0 20px", fontSize: 14, color: C.muted }}>{pasoActual.desc}</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                {step === 1 && <Paso1 f={f} set={set} err={err} />}
                {step === 2 && <Paso2 f={f} set={set} err={err} />}
                {step === 3 && <Paso3 f={f} set={set} err={err} tipoNueva={tipoNueva} setTipoNueva={setTipoNueva} />}
                {step === 4 && <Paso4 f={f} set={set} err={err} />}
                {step === 5 && <Paso5 f={f} set={set} err={err} bloqueadas={bloqueadas} />}
              </div>

              {msg && (
                <div role="alert" style={{ marginTop: 20 }}>
                  <Notice tone={msg.tone}>{msg.text}</Notice>
                </div>
              )}
              {borrador && faltan.length > 0 && step === 5 && !msg && (
                <div style={{ marginTop: 20 }}>
                  <Notice tone="info">Para publicar falta: {faltan.map((c) => CAMPO_VACANTE[c] ?? c).join(", ")}.</Notice>
                </div>
              )}

              <div className="vf-bar m-wrap" style={{ marginTop: 24, paddingTop: 18, borderTop: `1px solid ${C.border}`, display: "flex", gap: 10, alignItems: "center" }}>
                {step > 1 && <Btn onClick={() => setStep((x) => (x - 1) as Step)} disabled={!!busy}>← Anterior</Btn>}
                <span style={{ flex: 1 }} />
                {borrador ? (
                  <>
                    <Btn onClick={guardarBorrador} disabled={!!busy}>{busy === "borrador" ? "Guardando…" : "Guardar borrador"}</Btn>
                    {step < 5 ? (
                      <Btn kind="dark" onClick={continuar} disabled={!!busy}>{busy === "continuar" ? "Guardando…" : "Continuar →"}</Btn>
                    ) : (
                      <Btn kind="primary" onClick={publicar} disabled={!!busy || !verificada} title={verificada ? undefined : "Tu empresa todavía está en revisión"}>
                        {busy === "publicar" ? "Publicando…" : "Publicar vacante"}
                      </Btn>
                    )}
                  </>
                ) : (
                  <>
                    {step < 5 && <Btn onClick={() => setStep((x) => (x + 1) as Step)} disabled={!!busy}>Siguiente →</Btn>}
                    <Btn kind="primary" onClick={guardarCambios} disabled={!!busy}>{busy === "cambios" ? "Guardando…" : "Guardar cambios"}</Btn>
                  </>
                )}
              </div>
            </div>

            <aside className="vf-preview" aria-label="Vista previa en la app de estudiantes" style={{ position: "sticky", top: 24 }}>
              <p style={{ margin: "0 0 10px", fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: C.muted, textAlign: "center" }}>
                {step === 5 ? "Lo que verá al aplicar" : "Así la verá el estudiante"}
              </p>
              <Preview f={f} step={step} empresa={{ nombre: s.empresa.nombre, logo: s.empresa.logo_url }} />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

type PasoProps = { f: F; set: <K extends keyof F>(k: K, v: F[K]) => void; err: (...k: string[]) => string | undefined };

function Toggle<T extends string>({ label, options, value, onChange, invalid }: { label: string; options: [T, string][]; value: T | null; onChange: (v: T) => void; invalid?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="m-wrap" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          style={{ height: 40, padding: "0 16px", borderRadius: 10, border: `1.5px solid ${value === v ? C.forest : invalid ? C.red : C.border}`, background: value === v ? C.forest : "#fff", color: value === v ? C.off : C.ink, fontSize: 14, fontWeight: 600, cursor: "pointer" }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

const inp = (invalid?: boolean): CSSProperties => ({ ...inputStyle, borderColor: invalid ? C.red : C.border });

function Paso1({ f, set, err }: PasoProps) {
  return (
    <>
      <Field label="Título del puesto" htmlFor="vf-titulo" error={err("titulo")}>
        <input id="vf-titulo" className="ui-in" value={f.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ej. Analista de datos" style={inp(!!err("titulo"))} />
      </Field>
      <div className="vf-2">
        <Field label="Área / departamento" htmlFor="vf-depto" error={err("departamento")}>
          <input id="vf-depto" className="ui-in" value={f.departamento} onChange={(e) => set("departamento", e.target.value)} placeholder="Ej. Inteligencia de negocio" style={inp(!!err("departamento"))} />
        </Field>
        <Field label="Área de interés" htmlFor="vf-area" error={err("area_interes_id")} hint="Con esto la vacante sale a quien le interesa esa área.">
          <CatalogPicker id="vf-area" catalogo="areas-interes" value={f.area} onChange={(v) => set("area", v)} placeholder="Busca un área" invalid={!!err("area_interes_id")} />
        </Field>
      </div>
      <Field label="Modalidad" error={err("modalidad")}>
        <Toggle label="Modalidad" options={Object.entries(MODALIDAD) as [Modalidad, string][]} value={f.modalidad} onChange={(v) => set("modalidad", v)} invalid={!!err("modalidad")} />
      </Field>
      {f.modalidad !== "remoto" && (
        <div className="vf-2">
          <Field label="Ciudad" htmlFor="vf-ciudad" error={err("ciudad_id")}>
            <CatalogPicker id="vf-ciudad" catalogo="ciudades" value={f.ciudad} onChange={(v) => set("ciudad", v)} placeholder="Busca la ciudad" invalid={!!err("ciudad_id")} />
          </Field>
          <Field label="Colonia (opcional)" htmlFor="vf-colonia" error={err("colonia")}>
            <input id="vf-colonia" className="ui-in" value={f.colonia} onChange={(e) => set("colonia", e.target.value)} placeholder="Ej. Roma Norte" style={inp(!!err("colonia"))} />
          </Field>
        </div>
      )}
      <Field label="Tipo de puesto" error={err("tipo")}>
        <Toggle label="Tipo de puesto" options={Object.entries(TIPO_PUESTO) as [TipoPuesto, string][]} value={f.tipo} onChange={(v) => set("tipo", v)} invalid={!!err("tipo")} />
      </Field>
      <div className="vf-2">
        <Field label="Horas por semana" htmlFor="vf-horas" error={err("horas_por_semana")}>
          <input id="vf-horas" className="ui-in" type="number" inputMode="numeric" min={1} max={60} value={f.horas} onChange={(e) => set("horas", e.target.value)} placeholder="Ej. 30" style={inp(!!err("horas_por_semana"))} />
        </Field>
        <Field label="Duración (meses)" htmlFor="vf-duracion" error={err("duracion_meses")}>
          <input id="vf-duracion" className="ui-in" type="number" inputMode="numeric" min={1} max={60} value={f.duracion} onChange={(e) => set("duracion", e.target.value)} placeholder="Ej. 6" style={inp(!!err("duracion_meses"))} />
        </Field>
      </div>
      <div className="vf-2">
        <Field label="Sueldo mínimo (MXN al mes)" htmlFor="vf-smin" error={err("sueldo_minimo")}>
          <input id="vf-smin" className="ui-in" type="number" inputMode="numeric" min={0} step={500} value={f.smin} onChange={(e) => set("smin", e.target.value)} placeholder="Ej. 12000" style={inp(!!err("sueldo_minimo"))} />
        </Field>
        <Field label="Sueldo máximo (MXN al mes)" htmlFor="vf-smax" error={err("sueldo_maximo")}>
          <input id="vf-smax" className="ui-in" type="number" inputMode="numeric" min={0} step={500} value={f.smax} onChange={(e) => set("smax", e.target.value)} placeholder="Ej. 15000" style={inp(!!err("sueldo_maximo"))} />
        </Field>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
        <input type="checkbox" checked={f.svisible} onChange={(e) => set("svisible", e.target.checked)} /> Mostrar el sueldo a los estudiantes
      </label>
      <div className="vf-2">
        <Field label="Fecha de inicio" htmlFor="vf-inicio" error={err("fecha_inicio")}>
          <input id="vf-inicio" className="ui-in" type="date" value={f.inicio} onChange={(e) => set("inicio", e.target.value)} style={inp(!!err("fecha_inicio"))} />
        </Field>
        <Field label="Fecha límite para aplicar" htmlFor="vf-limite" error={err("fecha_limite")} hint="Hora de la Ciudad de México.">
          <input id="vf-limite" className="ui-in" type="date" min={hoyMx()} value={f.limite} onChange={(e) => set("limite", e.target.value)} style={inp(!!err("fecha_limite"))} />
        </Field>
      </div>
    </>
  );
}

function Paso2({ f, set, err }: PasoProps) {
  return (
    <>
      <Field label="Candidato ideal" htmlFor="vf-ideal" error={err("candidato_ideal")}>
        <textarea id="vf-ideal" className="ui-in vf-ta" rows={4} value={f.ideal} onChange={(e) => set("ideal", e.target.value)} placeholder="Qué tipo de persona buscas, en dos o tres frases." style={inp(!!err("candidato_ideal"))} />
      </Field>
      <Field label="Semestre mínimo" error={err("semestre_minimo")}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Btn small aria-label="Menos" onClick={() => set("semestre", f.semestre && f.semestre > 1 ? f.semestre - 1 : null)} disabled={f.semestre === null}>−</Btn>
          <span style={{ minWidth: 110, textAlign: "center", fontSize: 15, fontWeight: 700 }} aria-live="polite">{f.semestre ? `${f.semestre}.º semestre` : "Cualquiera"}</span>
          <Btn small aria-label="Más" onClick={() => set("semestre", Math.min(12, (f.semestre ?? 0) + 1))} disabled={(f.semestre ?? 0) >= 12}>+</Btn>
        </div>
      </Field>
      <Field label="Carreras preferidas" htmlFor="vf-carreras" error={err("carreras")} hint="Vacío = cualquier carrera.">
        <CatalogPicker id="vf-carreras" catalogo="carreras" multiple max={30} value={f.carreras} onChange={(v) => set("carreras", v)} placeholder="Busca una carrera" invalid={!!err("carreras")} />
      </Field>
      <Field label="Universidades preferidas" htmlFor="vf-unis" error={err("universidades")} hint="Vacío = cualquier universidad. Si no encuentras una, déjalo vacío: por ahora sólo Scout puede agregar universidades.">
        <CatalogPicker id="vf-unis" catalogo="universidades" multiple max={30} value={f.universidades} onChange={(v) => set("universidades", v)} placeholder="Busca una universidad o sus siglas" invalid={!!err("universidades")} />
      </Field>
    </>
  );
}

function Paso3({ f, set, err, tipoNueva, setTipoNueva }: PasoProps & { tipoNueva: "tecnica" | "blanda"; setTipoNueva: (t: "tecnica" | "blanda") => void }) {
  const proponer = async (nombre: string): Promise<Opcion> => {
    const h = await api<{ id: number; nombre: string; aprobada: boolean }>("/catalogos/habilidades", { method: "POST", body: { nombre, tipo: tipoNueva } });
    return { id: h.id, nombre: h.nombre, detalle: h.aprobada ? undefined : "propuesta, en revisión" };
  };
  const otras = (l: Opcion[]) => l.map((o) => o.id);
  return (
    <>
      <Field label="Indispensables" htmlFor="vf-nec" error={err("habilidades")} hint="En orden de importancia: la primera que elijas es la más importante.">
        <CatalogPicker id="vf-nec" catalogo="habilidades" multiple max={30} value={f.necesarias} onChange={(v) => set("necesarias", v.filter((h) => !otras(f.suman).includes(h.id)))} placeholder="Busca una habilidad" onCreate={proponer} invalid={!!err("habilidades")} />
      </Field>
      <Field label="Suman puntos" htmlFor="vf-suman" hint="Deseables: no son obligatorias, pero suben el match.">
        <CatalogPicker id="vf-suman" catalogo="habilidades" multiple max={30} value={f.suman} onChange={(v) => set("suman", v.filter((h) => !otras(f.necesarias).includes(h.id)))} placeholder="Busca una habilidad" onCreate={proponer} />
      </Field>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13, color: C.muted, marginBottom: 6 }}>Si agregas una habilidad que no está en la lista, es:</legend>
        <label style={{ marginRight: 16, fontSize: 14 }}>
          <input type="radio" checked={tipoNueva === "tecnica"} onChange={() => setTipoNueva("tecnica")} /> Técnica
        </label>
        <label style={{ fontSize: 14 }}>
          <input type="radio" checked={tipoNueva === "blanda"} onChange={() => setTipoNueva("blanda")} /> Blanda
        </label>
        <p style={{ margin: "6px 0 0", fontSize: 12, color: C.muted }}>Las habilidades nuevas las revisa Scout; mientras, sólo las ve tu empresa.</p>
      </fieldset>
    </>
  );
}

function Paso4({ f, set, err }: PasoProps) {
  return (
    <>
      <Field label="Descripción" htmlFor="vf-desc" error={err("descripcion")}>
        <textarea id="vf-desc" className="ui-in vf-ta" rows={5} value={f.descripcion} onChange={(e) => set("descripcion", e.target.value)} placeholder="Qué hará el estudiante y con quién." style={inp(!!err("descripcion"))} />
      </Field>
      <Field label="Responsabilidades · una por línea" htmlFor="vf-resp" error={err("responsabilidades")}>
        <textarea id="vf-resp" className="ui-in vf-ta" rows={4} value={f.responsabilidades} onChange={(e) => set("responsabilidades", e.target.value)} placeholder={"Construir tableros\nPresentar hallazgos al equipo"} style={inp(!!err("responsabilidades"))} />
      </Field>
      <Field label="Beneficios · uno por línea" htmlFor="vf-benef" error={err("beneficios")}>
        <textarea id="vf-benef" className="ui-in vf-ta" rows={3} value={f.beneficios} onChange={(e) => set("beneficios", e.target.value)} placeholder={"Mentoría\nHome office los viernes"} style={inp(!!err("beneficios"))} />
      </Field>
      <Field label="Así es la vida aquí" htmlFor="vf-cultura" error={err("cultura")} hint="Empieza con lo que escribiste en el perfil de tu empresa; puedes ajustarlo para esta vacante.">
        <textarea id="vf-cultura" className="ui-in vf-ta" rows={3} value={f.cultura} onChange={(e) => set("cultura", e.target.value)} style={inp(!!err("cultura"))} />
      </Field>
    </>
  );
}

function Paso5({ f, set, err, bloqueadas }: PasoProps & { bloqueadas: boolean }) {
  const upd = (k: string, patch: Partial<Q>) => set("preguntas", f.preguntas.map((q) => (q.key === k ? { ...q, ...patch } : q)));
  const docs = (Object.keys(DOCUMENTO) as TipoDocumento[]).filter((d) => d !== "cv");
  return (
    <>
      {bloqueadas && <Notice tone="warn">Alguien ya aplicó a esta vacante: ya no se pueden cambiar las preguntas ni los documentos que pide.</Notice>}
      <Field label="Documentos que pides" error={err("documentos")}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ fontSize: 14, color: C.muted }}>
            <input type="checkbox" checked disabled /> CV (siempre se pide)
          </label>
          {docs.map((d) => (
            <label key={d} style={{ fontSize: 14 }}>
              <input type="checkbox" disabled={bloqueadas} checked={f.documentos.includes(d)} onChange={(e) => set("documentos", e.target.checked ? [...f.documentos, d] : f.documentos.filter((x) => x !== d))} /> {DOCUMENTO[d]}
            </label>
          ))}
        </div>
      </Field>
      <div>
        <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600 }}>Preguntas para quien aplique (hasta 5)</p>
        {err("preguntas") && <p role="alert" style={{ margin: "0 0 8px", fontSize: 12, color: C.red }}>{err("preguntas")}</p>}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {f.preguntas.map((q, i) => (
            <div key={q.key} style={{ background: "#fff", border: `1px solid ${err(`preguntas.${i}`) ? C.red : C.border}`, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="m-wrap" style={{ display: "flex", gap: 8 }}>
                <input aria-label={`Pregunta ${i + 1}`} className="ui-in" disabled={bloqueadas} value={q.texto} onChange={(e) => upd(q.key, { texto: e.target.value })} placeholder="Escribe la pregunta" style={{ ...inputStyle, flex: 1, minWidth: 200 }} />
                <select aria-label={`Tipo de respuesta de la pregunta ${i + 1}`} className="ui-in" disabled={bloqueadas} value={q.tipo} onChange={(e) => upd(q.key, { tipo: e.target.value as TipoPregunta, opciones: e.target.value === "opcion_multiple" ? (q.opciones.length ? q.opciones : ["", ""]) : [] })} style={{ ...inputStyle, width: "auto" }}>
                  <option value="texto_libre">Texto libre</option>
                  <option value="si_no">Sí / No</option>
                  <option value="opcion_multiple">Opción múltiple</option>
                </select>
              </div>
              {q.tipo === "opcion_multiple" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingLeft: 12 }}>
                  {q.opciones.map((o, j) => (
                    <div key={j} style={{ display: "flex", gap: 6 }}>
                      <input aria-label={`Opción ${j + 1} de la pregunta ${i + 1}`} className="ui-in" disabled={bloqueadas} value={o} onChange={(e) => upd(q.key, { opciones: q.opciones.map((x, k) => (k === j ? e.target.value : x)) })} placeholder={`Opción ${j + 1}`} style={{ ...inputStyle, height: 38 }} />
                      {q.opciones.length > 2 && !bloqueadas && <Btn small aria-label={`Quitar opción ${j + 1}`} onClick={() => upd(q.key, { opciones: q.opciones.filter((_, k) => k !== j) })}>×</Btn>}
                    </div>
                  ))}
                  {q.opciones.length < 10 && !bloqueadas && (
                    <div>
                      <Btn small kind="ghost" onClick={() => upd(q.key, { opciones: [...q.opciones, ""] })}>+ Opción</Btn>
                    </div>
                  )}
                </div>
              )}
              <div className="m-wrap" style={{ display: "flex", gap: 18, alignItems: "center", fontSize: 13 }}>
                <label>
                  <input type="checkbox" disabled={bloqueadas} checked={q.privada} onChange={(e) => upd(q.key, { privada: e.target.checked, obligatoria: e.target.checked ? false : q.obligatoria })} /> Privada
                </label>
                <label style={{ color: q.privada ? C.muted : C.ink }}>
                  <input type="checkbox" disabled={bloqueadas || q.privada} checked={!q.privada && q.obligatoria} onChange={(e) => upd(q.key, { obligatoria: e.target.checked })} /> Obligatoria
                </label>
                <span style={{ flex: 1 }} />
                {!bloqueadas && <Btn small kind="danger" onClick={() => set("preguntas", f.preguntas.filter((x) => x.key !== q.key))}>Quitar</Btn>}
              </div>
              {q.privada && <p style={{ margin: 0, fontSize: 12, color: C.muted }}>Privada: no sale en la ficha de la vacante; el estudiante la ve al aplicar y puede dejarla en blanco.</p>}
              {err(`preguntas.${i}`) && <p role="alert" style={{ margin: 0, fontSize: 12, color: C.red }}>{err(`preguntas.${i}`)}</p>}
            </div>
          ))}
        </div>
        {f.preguntas.length < 5 && !bloqueadas && (
          <div style={{ marginTop: 10 }}>
            <Btn onClick={() => set("preguntas", [...f.preguntas, nuevaQ()])}>+ Agregar pregunta</Btn>
          </div>
        )}
      </div>
    </>
  );
}

/** Vista previa en un teléfono: la ficha (pasos 1–4) o lo que se pide al aplicar (paso 5, falla 22). */
function Preview({ f, step, empresa }: { f: F; step: Step; empresa: { nombre: string; logo: string | null } }) {
  const lugar = lugarYTipo({ ciudad: f.ciudad[0] ? { nombre: f.ciudad[0].nombre } : null, modalidad: f.modalidad, tipo: f.tipo });
  const pago = sueldo(f.smin || null, f.smax || null, true);
  const h3: CSSProperties = { margin: "14px 0 6px", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: C.dark, fontWeight: 700 };
  return (
    <div style={{ width: 320, margin: "0 auto", height: 600, borderRadius: 40, border: "10px solid #0d0d0d", background: "#fff", overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column" }}>
      <div style={{ background: C.forest, color: C.off, padding: "22px 18px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 34, height: 34, borderRadius: 9, background: C.lime, color: C.forest, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13, overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {empresa.logo ? <img src={empresa.logo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : iniciales(empresa.nombre)}
          </span>
          <span style={{ fontSize: 13, opacity: 0.8 }}>{empresa.nombre}</span>
        </div>
        <p style={{ margin: "12px 0 4px", fontSize: 20, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1 }}>{f.titulo.trim() || "Título del puesto"}</p>
        <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>{lugar || "Lugar y tipo de puesto"}</p>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 18px 18px", fontSize: 13, lineHeight: 1.5, color: "#262626" }}>
        {step === 5 ? (
          <>
            <p style={h3}>Documentos</p>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {["CV", ...f.documentos.map((d) => DOCUMENTO[d])].map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            <p style={h3}>Preguntas</p>
            {f.preguntas.filter((q) => q.texto.trim()).length === 0 ? (
              <p style={{ margin: 0, color: C.muted }}>Sin preguntas.</p>
            ) : (
              f.preguntas
                .filter((q) => q.texto.trim())
                .map((q, i) => (
                  <div key={q.key} style={{ marginBottom: 10, padding: 10, borderRadius: 10, background: "#f5f5f0" }}>
                    <p style={{ margin: 0, fontWeight: 700 }}>
                      {i + 1}. {q.texto} {q.privada || !q.obligatoria ? <span style={{ fontWeight: 400, color: C.muted }}>(opcional)</span> : null}
                    </p>
                    <p style={{ margin: "4px 0 0", color: C.muted }}>
                      {q.tipo === "si_no" ? "Sí · No" : q.tipo === "opcion_multiple" ? q.opciones.filter((o) => o.trim()).join(" · ") || "Opciones" : "Respuesta escrita"}
                    </p>
                  </div>
                ))
            )}
          </>
        ) : (
          <>
            {pago && <p style={{ margin: "12px 0 0", fontWeight: 700 }}>{pago}</p>}
            {f.limite && <p style={{ margin: "2px 0 0", color: C.muted }}>Aplica antes del {fecha(f.limite)}</p>}
            {f.descripcion.trim() && (
              <>
                <p style={h3}>La vacante</p>
                <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{f.descripcion}</p>
              </>
            )}
            {lineas(f.responsabilidades).length > 0 && (
              <>
                <p style={h3}>Qué harás</p>
                <ul style={{ margin: 0, paddingLeft: 18 }}>{lineas(f.responsabilidades).map((r, i) => <li key={i}>{r}</li>)}</ul>
              </>
            )}
            {(f.necesarias.length > 0 || f.suman.length > 0) && (
              <>
                <p style={h3}>Habilidades</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {[...f.necesarias, ...f.suman].map((h) => (
                    <span key={h.id} style={{ padding: "3px 8px", borderRadius: 6, background: f.necesarias.includes(h) ? C.forest : "#ecece6", color: f.necesarias.includes(h) ? C.off : C.ink, fontSize: 12 }}>{h.nombre}</span>
                  ))}
                </div>
              </>
            )}
            {(f.carreras.length > 0 || f.semestre) && (
              <>
                <p style={h3}>Buscamos</p>
                <p style={{ margin: 0 }}>{[f.carreras.map((c) => c.nombre).join(", "), f.semestre ? `desde ${f.semestre}.º semestre` : ""].filter(Boolean).join(" · ")}</p>
              </>
            )}
            {lineas(f.beneficios).length > 0 && (
              <>
                <p style={h3}>Beneficios</p>
                <ul style={{ margin: 0, paddingLeft: 18 }}>{lineas(f.beneficios).map((r, i) => <li key={i}>{r}</li>)}</ul>
              </>
            )}
            {f.cultura.trim() && (
              <>
                <p style={h3}>Así es la vida aquí</p>
                <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{f.cultura}</p>
              </>
            )}
            {!f.descripcion.trim() && !pago && <p style={{ marginTop: 16, color: C.muted }}>Lo que escribas aparece aquí.</p>}
          </>
        )}
      </div>
    </div>
  );
}
