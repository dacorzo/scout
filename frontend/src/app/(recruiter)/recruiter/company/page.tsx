"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { setEmpresa, useReady } from "@/lib/session";
import { COMPANY_SIZES } from "@/lib/company-defaults";
import { iniciales, lugarYTipo } from "@/lib/format";
import type { Empresa, Page as Pagina, Panel, VacanteEnLista } from "@/lib/types";
import { Btn, C, CatalogPicker, ErrorBox, inputStyle, Notice, type Opcion } from "@/components/ui";
import { Cargando, Hueso, PerfilEmpresaEsqueleto } from "@/components/Skeleton";

/**
 * Perfil de empresa (fallas 12, 13, 19, 24): todo sale de GET /reclutador/empresa y se guarda con
 * PATCH /empresa, PUT /empresa/cultura, /beneficios e /imagen/{logo|portada}. Sólo el administrador edita.
 * Las cifras son las del Panel (GET /reclutador/panel); no se calcula nada aquí.
 */

const TIPOS_IMAGEN = ["image/png", "image/jpeg", "image/webp"];
const MAX_IMAGEN = 5 * 1024 * 1024;
const NUEVO = -1; // «Otro» valor: va como valor_nuevo, no como id

type Draft = {
  descripcion: string;
  como_es_trabajar: string;
  sitio_web: string;
  industria: string;
  tamano: string;
  ciudad: Opcion[];
  colonia: string;
  anio_fundacion: string;
  linkedin_url: string;
  instagram: string;
  correo_contacto: string;
  valores: Opcion[];
  carreras: Opcion[];
  beneficios: string[];
};

const TEXTOS = ["descripcion", "como_es_trabajar", "sitio_web", "industria", "tamano", "colonia", "linkedin_url", "instagram", "correo_contacto"] as const;

function toDraft(e: Empresa): Draft {
  return {
    descripcion: e.descripcion ?? "",
    como_es_trabajar: e.como_es_trabajar ?? "",
    sitio_web: e.sitio_web ?? "",
    industria: e.industria ?? "",
    tamano: e.tamano ?? "",
    ciudad: e.ciudad ? [{ id: e.ciudad.id, nombre: e.ciudad.nombre, detalle: e.ciudad.estado }] : [],
    colonia: e.colonia ?? "",
    anio_fundacion: e.anio_fundacion ? String(e.anio_fundacion) : "",
    linkedin_url: e.linkedin_url ?? "",
    instagram: e.instagram ?? "",
    correo_contacto: e.correo_contacto ?? "",
    valores: e.valores.map((v) => ({ id: v.id, nombre: v.nombre, detalle: v.aprobado ? undefined : "en revisión de Scout" })),
    carreras: e.carreras.map((c) => ({ id: c.id, nombre: c.nombre })),
    beneficios: [...e.beneficios],
  };
}

const ids = (l: Opcion[]) => l.map((o) => o.id).join(",");

const CSS = `
.cp-ta { height: auto !important; padding: 12px 14px !important; line-height: 1.6; resize: vertical; }
@media (max-width: 760px) {
  .cp-hero { height: 150px !important; }
  .cp-name { font-size: 28px !important; }
  .cp-strip { grid-template-columns: 1fr !important; row-gap: 12px; }
  .cp-metrics { grid-template-columns: 1fr 1fr !important; gap: 14px !important; }
  .cp-metrics > div { border-left: 0 !important; padding: 0 !important; }
  .cp-bar { padding: 12px 16px !important; flex-wrap: wrap; }
}
`;

const sectionTitle: CSSProperties = { margin: "0 0 14px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: C.dark };
const errorText: CSSProperties = { margin: "6px 0 0", fontSize: 12, color: C.red };

export default function CompanyPage() {
  const s = useReady();
  const [empresa, setLocal] = useState<Empresa | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [vacantes, setVacantes] = useState<VacanteEnLista[] | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<Empresa>("/reclutador/empresa")
      .then((e) => {
        setLocal(e);
        setEmpresa(e);
      })
      .catch((e) => setError(errorMessage(e)));
    api<Panel>("/reclutador/panel").then(setPanel).catch(() => setPanel(null));
    api<Pagina<VacanteEnLista>>("/reclutador/vacantes?estado=activa&limite=50").then((p) => setVacantes(p.elementos)).catch(() => setVacantes([]));
  }, []);
  useEffect(load, [load]);

  const sheet: CSSProperties = { flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, overflow: "clip", display: "flex", flexDirection: "column" };
  if (!s) return null;
  if (error)
    return (
      <div className="page-sheet m-pad" style={{ ...sheet, padding: 40 }}>
        <ErrorBox message={error} onRetry={load} />
      </div>
    );
  if (!empresa)
    return (
      <div className="page-sheet" style={sheet}>
        <style>{CSS}</style>
        <PerfilEmpresaEsqueleto />
      </div>
    );
  return (
    <div className="page-sheet" style={sheet}>
      <style>{CSS}</style>
      <Perfil
        empresa={empresa}
        admin={s.yo.papel === "administrador"}
        correo={s.user.email}
        panel={panel}
        vacantes={vacantes}
        onSaved={(e) => {
          setLocal(e);
          setEmpresa(e);
        }}
      />
    </div>
  );
}

function Perfil({ empresa, admin, correo, panel, vacantes, onSaved }: { empresa: Empresa; admin: boolean; correo: string; panel: Panel | null; vacantes: VacanteEnLista[] | null; onSaved: (e: Empresa) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(empresa));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "warn" | "error" } | null>(null);
  const [beneficio, setBeneficio] = useState("");
  const logoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const base = toDraft(empresa);
  const p = editing ? draft : base;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(base);

  const startEditing = () => {
    setDraft(toDraft(empresa));
    setCampos({});
    setNotice(null);
    setEditing(true);
  };

  const save = async () => {
    setBusy(true);
    setCampos({});
    setNotice(null);
    const antes = empresa.estado_verificacion;
    try {
      let e = empresa;
      // Sólo lo que cambió; vacío = null (borra el dato)
      const cambios: Record<string, unknown> = {};
      for (const k of TEXTOS) if (draft[k].trim() !== base[k].trim()) cambios[k] = draft[k].trim() || null;
      if (draft.anio_fundacion !== base.anio_fundacion) cambios.anio_fundacion = draft.anio_fundacion ? Number(draft.anio_fundacion) : null;
      if (ids(draft.ciudad) !== ids(base.ciudad)) cambios.ciudad_id = draft.ciudad[0]?.id ?? null;
      if (Object.keys(cambios).length) e = await api<Empresa>("/reclutador/empresa", { method: "PATCH", body: cambios });
      if (ids(draft.valores) !== ids(base.valores) || ids(draft.carreras) !== ids(base.carreras)) {
        const nuevo = draft.valores.find((v) => v.id === NUEVO);
        e = await api<Empresa>("/reclutador/empresa/cultura", {
          method: "PUT",
          body: { valores: draft.valores.filter((v) => v.id !== NUEVO).map((v) => v.id), valor_nuevo: nuevo?.nombre ?? null, carreras: draft.carreras.map((c) => c.id) },
        });
      }
      if (JSON.stringify(draft.beneficios) !== JSON.stringify(base.beneficios)) e = await api<Empresa>("/reclutador/empresa/beneficios", { method: "PUT", body: { beneficios: draft.beneficios } });
      onSaved(e);
      setEditing(false);
      if (antes === "en_revision" && e.estado_verificacion === "verificada") setNotice({ text: "Perfil guardado. Tu sitio web coincide con tu correo: tu empresa quedó verificada y ya puedes publicar.", tone: "ok" });
      else setNotice({ text: "Perfil guardado. Así lo ven los estudiantes.", tone: "ok" });
    } catch (err) {
      setCampos(fieldErrors(err));
      setNotice({ text: errorMessage(err), tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const pickImage = (cual: "logo" | "portada") => async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    if (!TIPOS_IMAGEN.includes(file.type)) return setNotice({ text: "Sube una imagen JPG, PNG o WebP.", tone: "error" });
    if (file.size > MAX_IMAGEN) return setNotice({ text: "La imagen pesa más de 5 MB. Prueba con una más ligera.", tone: "error" });
    const form = new FormData();
    form.append("archivo", file);
    setNotice({ text: "Subiendo imagen…", tone: "ok" });
    try {
      onSaved(await api<Empresa>(`/reclutador/empresa/imagen/${cual}`, { method: "PUT", form }));
      setNotice({ text: cual === "logo" ? "Logo actualizado." : "Portada actualizada.", tone: "ok" });
    } catch (err) {
      setNotice({ text: errorMessage(err), tone: "error" });
    }
  };

  const r = panel?.resumen;
  const metrics = [
    { label: "Visitas al perfil", value: r?.visitas_perfil_semana, unit: "esta semana" },
    { label: "Estudiantes que guardaron tu empresa", value: r?.estudiantes_que_la_guardaron, unit: "en total" },
    { label: "Vistas a tus vacantes", value: r?.vistas_vacantes_semana, unit: "esta semana" },
    { label: "Estudiantes contratados", value: r?.estudiantes_contratados, unit: "en total" },
  ];
  const verif =
    empresa.estado_verificacion === "verificada"
      ? { text: "✓ Empresa verificada", tone: "ok" as const }
      : empresa.estado_verificacion === "rechazada"
        ? { text: "Verificación rechazada", tone: "bad" as const }
        : { text: "En revisión", tone: "warn" as const };
  const dominio = correo.split("@")[1] ?? "";
  const imgButton: CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, height: 34, padding: "0 14px", border: 0, borderRadius: 17, background: "rgba(13,13,13,0.6)", color: C.off, fontSize: 13, fontWeight: 600, cursor: "pointer" };

  const text = (k: (typeof TEXTOS)[number], label: string, placeholder: string, type = "text") => (
    <Row label={label} error={editing ? campos[k] : undefined}>
      {editing ? (
        <input aria-label={label} type={type} className="ui-in" value={draft[k]} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} style={{ ...inputStyle, textAlign: "right", borderColor: campos[k] ? C.red : undefined }} />
      ) : (
        p[k] || null
      )}
    </Row>
  );

  return (
    <>
      <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pickImage("logo")} />
      <input ref={coverInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pickImage("portada")} />

      <div className="cp-hero" style={{ position: "relative", height: 220, background: C.forest, overflow: "hidden" }}>
        {empresa.portada_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={empresa.portada_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        ) : (
          <svg viewBox="0 0 1440 220" preserveAspectRatio="xMidYMid slice" width="100%" height="220" aria-hidden="true" style={{ display: "block", opacity: 0.55 }}>
            <rect width="1440" height="220" fill="#bfe0c8" />
            <circle cx="200" cy="60" r="28" fill="#f5f5f0" />
            <polygon points="0,165 200,80 400,120 600,70 800,110 1000,60 1200,100 1440,75 1440,165" fill="#7fae8a" />
            <polygon points="0,165 180,110 350,140 550,100 750,130 950,90 1150,120 1350,95 1440,105 1440,165" fill="#3f6b43" />
            <rect x="0" y="165" width="1440" height="60" fill="#103713" />
          </svg>
        )}
        <div aria-hidden style={{ position: "absolute", inset: 0, background: empresa.portada_url ? "linear-gradient(90deg, rgba(16,55,19,0.55) 0%, rgba(16,55,19,0) 60%)" : "linear-gradient(90deg, #103713 0%, rgba(16,55,19,0.85) 35%, rgba(16,55,19,0.15) 100%)" }} />
        {admin && (
          <div style={{ position: "absolute", right: 20, bottom: 16 }}>
            <button type="button" className="ui-btn" onClick={() => coverInput.current?.click()} style={imgButton}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: "block", flex: "none" }}><path d="M4 7h3l2-3h6l2 3h3v13H4z" /><circle cx="12" cy="13" r="4" /></svg>
              {empresa.portada_url ? "Cambiar portada" : "Subir portada"}
            </button>
          </div>
        )}
      </div>

      <div className="m-stack m-pad" style={{ padding: "0 40px", display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 24, alignItems: "end" }}>
        <div style={{ position: "relative", zIndex: 2, marginTop: -56 }}>
          <div style={{ width: 112, height: 112, boxSizing: "border-box", borderRadius: 25, border: `4px solid ${C.off}`, background: C.lime, color: C.forest, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, fontWeight: 800, letterSpacing: "-0.05em", boxShadow: "0 12px 28px rgba(0,0,0,0.15)", overflow: "hidden" }}>
            {empresa.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={empresa.logo_url} alt={`Logo de ${empresa.nombre}`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            ) : (
              iniciales(empresa.nombre)
            )}
          </div>
          {admin && (
            <button type="button" className="ui-btn" onClick={() => logoInput.current?.click()} aria-label="Cambiar logo" title="Cambiar logo" style={{ ...imgButton, position: "absolute", right: -8, bottom: -8, width: 34, padding: 0, justifyContent: "center", background: C.ink, boxShadow: `0 0 0 3px ${C.off}` }}>
              <svg width="15" height="15" style={{ display: "block" }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
            </button>
          )}
        </div>
        <div style={{ paddingTop: 18, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <h1 className="cp-name" style={{ margin: 0, fontSize: 38, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1.1, overflowWrap: "anywhere" }}>{empresa.nombre}</h1>
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: verif.tone === "ok" ? C.dark : verif.tone === "warn" ? "#b7791f" : verif.tone === "bad" ? "#c0392b" : C.muted }}>{verif.text}</span>
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 16, color: "#4d4d4d" }}>{[empresa.industria, empresa.tamano, empresa.ciudad?.nombre].filter(Boolean).join(" · ") || "Completa tu información general"}</p>
        </div>
        <div style={{ paddingBottom: 6 }}>
          {admin && !editing && (
            <button type="button" onClick={startEditing} style={{ height: 44, padding: "0 20px", border: 0, borderRadius: 15, background: C.ink, color: C.off, fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
              Editar perfil
            </button>
          )}
        </div>
      </div>

      {(empresa.estado_verificacion !== "verificada" || notice) && (
        <div className="m-pad" style={{ padding: "20px 40px 0", display: "flex", flexDirection: "column", gap: 10 }}>
          {empresa.estado_verificacion === "en_revision" && (
            <Notice tone="warn" title="Tu empresa está en revisión: todavía no puedes publicar vacantes">
              Tampoco puedes invitar estudiantes ni ver sugeridos. Puedes preparar borradores mientras tanto.{" "}
              {dominio && <>Se verifica sola si el sitio web de la empresa es del mismo dominio que tu correo (<strong>{dominio}</strong>); si no, el equipo de Scout la revisa a mano en 1–2 días hábiles.</>}
            </Notice>
          )}
          {empresa.estado_verificacion === "rechazada" && (
            <Notice tone="error" title="No pudimos verificar tu empresa">
              No puedes publicar vacantes. Escríbenos para revisarlo.
            </Notice>
          )}
          {notice && (
            <div role="status">
              <Notice tone={notice.tone}>{notice.text}</Notice>
            </div>
          )}
        </div>
      )}

      <div className="m-pad cp-strip" style={{ marginTop: 28, background: "#f0ece0", padding: "20px 40px", display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", alignItems: "center", opacity: editing ? 0.6 : 1, transition: "opacity 200ms" }}>
        <p style={{ margin: 0, paddingRight: 28, display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: C.muted }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3.2 3.7" /><path d="M6.6 6.6C4.4 8 3 12 3 12s4 6 9 6a8.6 8.6 0 0 0 4-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
          Sólo tu equipo ve esto
        </p>
        <div className="cp-metrics" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))" }}>
          {metrics.map((m, i) => (
            <div key={m.label} data-testid={`metrica-${i}`} style={{ padding: "2px 24px", borderLeft: "1px solid #ddd8c8" }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "#4d4d4d" }}>{m.label}</p>
              <p style={{ margin: "4px 0 0", display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{m.value ?? "—"}</span>
                <span style={{ fontSize: 13, color: C.muted }}>{m.unit}</span>
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="m-stack m-pad" style={{ flex: 1, padding: "40px 40px 64px", display: "grid", gridTemplateColumns: "minmax(0,60fr) minmax(0,40fr)", gap: 56, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
          <section>
            <h2 style={sectionTitle}>Sobre la empresa</h2>
            {editing ? (
              <>
                <textarea aria-label="Sobre la empresa" className="ui-in cp-ta" rows={4} value={draft.descripcion} onChange={(e) => set("descripcion", e.target.value)} placeholder="Qué hace tu empresa y a quién ayuda, en dos o tres frases." style={inputStyle} />
                {campos.descripcion && <p style={errorText}>{campos.descripcion}</p>}
              </>
            ) : p.descripcion ? (
              <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: "#262626", whiteSpace: "pre-wrap" }}>{p.descripcion}</p>
            ) : (
              <p style={{ margin: 0, fontSize: 15, color: C.muted }}>Todavía no cuentas qué hace tu empresa.</p>
            )}
          </section>

          {/* Falla 24: «Cómo es trabajar con ustedes» vive en su propia sección */}
          <section style={{ background: "#fff", border: `1px solid ${C.border}`, borderRadius: 16, padding: 24 }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>Cómo es trabajar con ustedes</h2>
            {editing ? (
              <>
                <textarea aria-label="Cómo es trabajar con ustedes" className="ui-in cp-ta" rows={4} value={draft.como_es_trabajar} onChange={(e) => set("como_es_trabajar", e.target.value)} placeholder="Cómo es un día normal, cómo trabaja el equipo, qué celebran." style={inputStyle} />
                {campos.como_es_trabajar && <p style={errorText}>{campos.como_es_trabajar}</p>}
              </>
            ) : p.como_es_trabajar ? (
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "#262626", whiteSpace: "pre-wrap" }}>{p.como_es_trabajar}</p>
            ) : (
              <p style={{ margin: 0, fontSize: 15, color: C.muted }}>Todavía no lo cuentas. Es lo que más leen los estudiantes antes de mostrar interés.</p>
            )}
            <h3 style={{ ...sectionTitle, margin: "20px 0 10px" }}>Valores</h3>
            {editing ? (
              <>
                <CatalogPicker
                  id="cp-valores"
                  catalogo="valores"
                  multiple
                  max={3}
                  value={draft.valores}
                  onChange={(v) => set("valores", v)}
                  placeholder="Busca un valor"
                  onCreate={draft.valores.some((v) => v.id === NUEVO) ? undefined : async (nombre) => ({ id: NUEVO, nombre, detalle: "nuevo, lo revisa Scout" })}
                  invalid={!!campos.valores || !!campos.valor_nuevo}
                />
                <p style={{ margin: "6px 0 0", fontSize: 12, color: campos.valores || campos.valor_nuevo ? C.red : C.muted }}>{campos.valores || campos.valor_nuevo || "Hasta 3. Un valor nuevo lo revisa Scout antes de mostrarlo a los estudiantes."}</p>
              </>
            ) : (
              <Tags items={p.valores.map((v) => v.nombre + (v.detalle ? ` (${v.detalle})` : ""))} empty="Sin valores" />
            )}
          </section>

          <section>
            <h2 style={sectionTitle}>Carreras que buscan</h2>
            {editing ? (
              <>
                <CatalogPicker id="cp-carreras" catalogo="carreras" multiple max={30} value={draft.carreras} onChange={(v) => set("carreras", v)} placeholder="Busca una carrera" invalid={!!campos.carreras} />
                {campos.carreras && <p style={errorText}>{campos.carreras}</p>}
              </>
            ) : (
              <Tags items={p.carreras.map((c) => c.nombre)} empty="Sin carreras" />
            )}
          </section>

          <section>
            <h2 style={sectionTitle}>Beneficios</h2>
            {editing ? (
              <>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                  {draft.beneficios.map((b, i) => (
                    <span key={`${b}-${i}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 34, padding: "0 6px 0 12px", background: "#fff", border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 14 }}>
                      {b}
                      <button type="button" aria-label={`Quitar ${b}`} onClick={() => set("beneficios", draft.beneficios.filter((_, j) => j !== i))} style={{ width: 22, height: 22, border: 0, background: "transparent", fontSize: 16, color: C.muted, cursor: "pointer" }}>
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <form
                  className="m-wrap"
                  style={{ display: "flex", gap: 8 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const t = beneficio.trim();
                    if (t && !draft.beneficios.some((b) => b.toLowerCase() === t.toLowerCase())) set("beneficios", [...draft.beneficios, t]);
                    setBeneficio("");
                  }}
                >
                  <input aria-label="Nuevo beneficio" className="ui-in" value={beneficio} onChange={(e) => setBeneficio(e.target.value)} placeholder="Ej. Home office los viernes" style={{ ...inputStyle, flex: 1, minWidth: 180 }} />
                  <Btn type="submit" disabled={!beneficio.trim() || draft.beneficios.length >= 20}>
                    Agregar
                  </Btn>
                </form>
                <p style={{ margin: "6px 0 0", fontSize: 12, color: campos.beneficios ? C.red : C.muted }}>{campos.beneficios || "Hasta 20."}</p>
              </>
            ) : (
              <Tags items={p.beneficios} empty="Sin beneficios" />
            )}
          </section>

          <section>
            <h2 style={{ ...sectionTitle, display: "flex", alignItems: "baseline", gap: 10 }}>
              Vacantes publicadas {vacantes && <span style={{ fontSize: 14, fontWeight: 400, letterSpacing: 0, textTransform: "none", color: C.muted }}>{vacantes.length}</span>}
            </h2>
            {!vacantes && (
              <Cargando label="Cargando vacantes…">
                <div style={{ borderTop: `1px solid ${C.border}` }}>
                  {["62%", "48%"].map((w) => (
                    <div key={w} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, padding: "14px 0", borderBottom: `1px solid ${C.border}` }}>
                      <div style={{ flex: 1 }}>
                        <Hueso w={w} h={15} />
                        <Hueso w="40%" h={10} style={{ marginTop: 8 }} />
                      </div>
                      <Hueso w={96} h={13} />
                    </div>
                  ))}
                </div>
              </Cargando>
            )}
            {vacantes?.length === 0 && (
              <p style={{ margin: 0, padding: "16px 0", borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}`, fontSize: 15, color: C.muted }}>
                No tienes vacantes publicadas. <Link href="/recruiter/vacancies" style={{ fontWeight: 600, color: C.forest }}>Ir a Mis vacantes</Link>
              </p>
            )}
            <ul style={{ margin: 0, padding: 0, listStyle: "none", borderTop: vacantes?.length ? `1px solid ${C.border}` : "none" }}>
              {vacantes?.map((v) => (
                <li key={v.id} className="m-wrap" style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "center", padding: "14px 0", borderBottom: `1px solid ${C.border}` }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 17, fontWeight: 700 }}>{v.titulo}</span>
                    <span style={{ display: "block", marginTop: 3, fontSize: 14, color: C.muted }}>{[v.departamento, lugarYTipo(v)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <Link href={`/recruiter/vacancies/${v.id}`} style={{ fontSize: 15, fontWeight: 600, color: C.ink, textDecoration: "none", whiteSpace: "nowrap" }}>
                    Ver vacante →
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside style={{ display: "flex", flexDirection: "column", gap: 36 }}>
          <section>
            <h2 style={sectionTitle}>Información general</h2>
            <dl style={{ margin: 0 }}>
              {text("sitio_web", "Sitio web", "tuempresa.mx")}
              {text("industria", "Industria", "Ej. Tecnología · Software")}
              <Row label="Tamaño" error={editing ? campos.tamano : undefined}>
                {editing ? (
                  <select aria-label="Tamaño" className="ui-in" value={draft.tamano} onChange={(e) => set("tamano", e.target.value)} style={{ ...inputStyle, textAlign: "right" }}>
                    <option value="">Sin dato</option>
                    {[...COMPANY_SIZES, ...(draft.tamano && !COMPANY_SIZES.includes(draft.tamano) ? [draft.tamano] : [])].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                ) : (
                  p.tamano || null
                )}
              </Row>
              <Row label="Ciudad" error={editing ? campos.ciudad_id : undefined}>
                {editing ? (
                  <div style={{ textAlign: "left" }}>
                    <CatalogPicker id="cp-ciudad" catalogo="ciudades" value={draft.ciudad} onChange={(v) => set("ciudad", v)} placeholder="Busca tu ciudad" invalid={!!campos.ciudad_id} />
                  </div>
                ) : (
                  p.ciudad[0]?.nombre ?? null
                )}
              </Row>
              {text("colonia", "Colonia", "Ej. Roma Norte")}
              <Row label="Fundación" error={editing ? campos.anio_fundacion : undefined}>
                {editing ? (
                  <input aria-label="Año de fundación" inputMode="numeric" maxLength={4} className="ui-in" value={draft.anio_fundacion} onChange={(e) => set("anio_fundacion", e.target.value.replace(/\D/g, ""))} placeholder="Ej. 2019" style={{ ...inputStyle, textAlign: "right" }} />
                ) : (
                  p.anio_fundacion || null
                )}
              </Row>
            </dl>
          </section>

          <section>
            <h2 style={sectionTitle}>Redes y contacto</h2>
            <dl style={{ margin: 0 }}>
              {text("linkedin_url", "LinkedIn", "linkedin.com/company/…")}
              {text("instagram", "Instagram", "@tuempresa")}
              {text("correo_contacto", "Correo", "talento@tuempresa.mx", "email")}
            </dl>
          </section>

          <section style={{ background: C.forest, color: C.off, borderRadius: 16, padding: 24 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>Así te ven los estudiantes</h2>
            <div className="m-stack" style={{ marginTop: 18, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div style={{ padding: 18, borderRadius: 12, background: C.lime, color: C.ink }}>
                <span style={{ display: "block", fontSize: 36, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1 }}>{r?.tasa_respuesta != null ? `${r.tasa_respuesta}%` : "—"}</span>
                <span style={{ display: "block", marginTop: 8, fontSize: 14 }}>Tasa de respuesta</span>
              </div>
              <div style={{ padding: 18, borderRadius: 12, background: "#1a4a1e" }}>
                <span style={{ display: "block", fontSize: 36, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1 }}>{r?.dias_tipicos_respuesta != null ? `${r.dias_tipicos_respuesta} ${r.dias_tipicos_respuesta === 1 ? "día" : "días"}` : "—"}</span>
                <span style={{ display: "block", marginTop: 8, fontSize: 14, color: "#d4ddd4" }}>Tiempo típico de respuesta</span>
              </div>
            </div>
            {r?.tasa_respuesta == null && <p style={{ margin: "14px 0 0", fontSize: 13, lineHeight: 1.5, color: "#b8c7b9" }}>Aparecen cuando respondas a tus primeros candidatos.</p>}
          </section>

          {!admin && <Notice>Sólo un administrador de {empresa.nombre} puede editar este perfil.</Notice>}
        </aside>
      </div>

      {editing && (
        <div className="cp-bar" style={{ position: "sticky", bottom: 0, zIndex: 20, background: C.ink, color: C.off, padding: "14px 40px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, boxShadow: "0 -10px 30px rgba(0,0,0,0.2)" }}>
          <span style={{ fontSize: 14, color: Object.keys(campos).length ? "#ff9b8a" : "rgba(245,245,240,0.7)" }}>
            {Object.keys(campos).length ? "Revisa los campos marcados en rojo." : dirty ? "Tienes cambios sin guardar." : "Editando tu perfil de empresa."}
          </span>
          <div style={{ display: "flex", gap: 10 }}>
            <Btn onClick={() => setEditing(false)} disabled={busy} style={{ background: "transparent", color: C.off, borderColor: "rgba(245,245,240,0.3)" }}>
              Cancelar
            </Btn>
            <Btn kind="primary" onClick={save} disabled={!dirty || busy}>
              {busy ? "Guardando…" : "Guardar cambios"}
            </Btn>
          </div>
        </div>
      )}
    </>
  );
}

function Tags({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) return <span style={{ fontSize: 14, color: "#a3a39d" }}>{empty}</span>;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {items.map((t, i) => (
        <span key={`${t}-${i}`} style={{ display: "inline-flex", alignItems: "center", height: 32, padding: "0 12px", background: "#fff", border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 14 }}>
          {t}
        </span>
      ))}
    </div>
  );
}

function Row({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  const vacio = children === "" || children == null;
  return (
    <div style={{ borderBottom: `1px solid ${C.border}`, padding: "6px 0" }}>
      <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "130px minmax(0,1fr)", gap: 12, alignItems: "center", minHeight: 36 }}>
        <dt style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: C.muted }}>{label}</dt>
        <dd style={{ margin: 0, fontSize: 15, fontWeight: 600, color: vacio ? "#a3a39d" : C.ink, textAlign: "right", overflowWrap: "anywhere" }}>{vacio ? "—" : children}</dd>
      </div>
      {error && <p style={{ ...errorText, textAlign: "right" }}>{error}</p>}
    </div>
  );
}
