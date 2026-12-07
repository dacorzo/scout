"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, apiAll, errorMessage, fieldErrors, supabase } from "@/lib/api";
import { fecha, hace } from "@/lib/format";
import { signOut } from "@/lib/session";
import { Btn, C, CatalogPicker, ErrorBox, Field, Loading, Modal, Notice, Page, UI_CSS, type Opcion } from "@/components/ui";

/**
 * Administración de Scout (versión 8): sólo para cuentas con `usuario.rol = 'administrador'`.
 * Empresas por verificar, habilidades y valores que alguien propuso con «Otro».
 * Todo sale de /v1/admin (docs/api.md, «Administrador de Scout»).
 */

type EstadoEmpresa = "en_revision" | "verificada" | "rechazada";
type EmpresaParaRevisar = {
  id: number;
  nombre: string;
  sitio_web: string | null;
  dominio_correo: string | null;
  industria: string | null;
  tamano: string | null;
  estado_verificacion: EstadoEmpresa;
  metodo_verificacion: "dominio" | "manual" | null;
  verificada_en: string | null;
  creada_en: string;
  administrador: { nombre_completo: string; correo: string } | null;
};
type HabilidadPropuesta = { id: number; nombre: string; tipo: "tecnica" | "blanda"; propuesto_por_nombre: string | null; lo_usan: number };
type ValorPropuesto = { id: number; nombre: string; propuesto_por_nombre: string | null; empresa: string | null; lo_usan: number };
type Propuestas = { habilidades: HabilidadPropuesta[]; valores: ValorPropuesto[] };

type Tab = "empresas" | "habilidades" | "valores";

export default function AdminPage() {
  const router = useRouter();
  const [acceso, setAcceso] = useState<"cargando" | "si" | "no">("cargando");
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        if (!data.session) {
          router.replace("/");
          return;
        }
        return api("/admin/yo").then(() => setAcceso("si"));
      })
      .catch((e) => {
        setMensaje(e instanceof ApiError && e.status === 403 ? "Esta sección es sólo para el equipo de Scout." : errorMessage(e));
        setAcceso("no");
      });
  }, [router]);

  const salir = async () => {
    await signOut();
    router.replace("/");
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: C.forest }}>
      <style>{UI_CSS + ADMIN_CSS}</style>
      <header className="m-pad" style={{ padding: "28px 40px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, whiteSpace: "nowrap" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/scout-icon.png" alt="" width={34} height={34} style={{ display: "block", borderRadius: 9, boxShadow: "0 0 0 1px rgba(171,235,104,0.25)" }} />
          <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em", color: C.off }}>Scout</span>
          <span style={{ width: 1, height: 18, background: "rgba(245,245,240,0.25)" }} />
          <span style={{ fontSize: 16, color: "rgba(245,245,240,0.6)" }}>Administración</span>
        </div>
        {acceso !== "cargando" && (
          <button type="button" onClick={salir} className="ad-salir" style={{ border: "1.5px solid rgba(245,245,240,0.3)", background: "transparent", color: C.off, borderRadius: 12, height: 36, padding: "0 14px", fontFamily: "inherit", fontSize: 14, cursor: "pointer" }}>
            Cerrar sesión
          </button>
        )}
      </header>

      {acceso === "cargando" ? (
        <div className="page-sheet" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0" }} aria-busy="true" />
      ) : acceso === "no" ? (
        <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, color: C.ink, borderRadius: "24px 24px 0 0", padding: "48px 40px" }}>
          <div style={{ maxWidth: 520, margin: "0 auto", textAlign: "center", display: "flex", flexDirection: "column", gap: 16, alignItems: "center" }}>
            <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em" }}>No tienes acceso</h1>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: C.muted }}>{mensaje}</p>
            <Btn kind="dark" onClick={() => router.replace("/")}>Ir al inicio</Btn>
          </div>
        </div>
      ) : (
        <Admin />
      )}
    </div>
  );
}

function Admin() {
  const [tab, setTab] = useState<Tab>("empresas");
  const [estado, setEstado] = useState<EstadoEmpresa>("en_revision");
  const [empresas, setEmpresas] = useState<EmpresaParaRevisar[] | null>(null);
  const [enRevision, setEnRevision] = useState<number | null>(null);
  const [propuestas, setPropuestas] = useState<Propuestas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const cargarEmpresas = useCallback(() => {
    setEmpresas(null);
    apiAll<EmpresaParaRevisar>(`/admin/empresas?estado=${estado}`)
      .then((xs) => {
        setEmpresas(xs);
        if (estado === "en_revision") setEnRevision(xs.length);
      })
      .catch((e) => setError(errorMessage(e)));
  }, [estado]);
  const cargarPropuestas = useCallback(() => {
    api<Propuestas>("/admin/propuestas").then(setPropuestas).catch((e) => setError(errorMessage(e)));
  }, []);

  useEffect(cargarEmpresas, [cargarEmpresas]);
  useEffect(cargarPropuestas, [cargarPropuestas]);
  useEffect(() => {
    if (estado !== "en_revision") apiAll<EmpresaParaRevisar>("/admin/empresas?estado=en_revision").then((xs) => setEnRevision(xs.length)).catch(() => null);
  }, [estado]);

  const listo = (text: string) => setAviso({ tone: "ok", text });
  const fallo = (e: unknown) => setAviso({ tone: "error", text: errorMessage(e) });

  const tabs: [Tab, string, number | null][] = [
    ["empresas", "Empresas", enRevision],
    ["habilidades", "Habilidades", propuestas?.habilidades.length ?? null],
    ["valores", "Valores", propuestas?.valores.length ?? null],
  ];

  return (
    <Page eyebrow="Equipo de Scout" title="Por revisar">
      <div role="tablist" aria-label="Qué revisar" className="m-wrap" style={{ display: "flex", gap: 28, borderBottom: `1px solid ${C.border}`, marginBottom: 24 }}>
        {tabs.map(([k, t, n]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => {
              setTab(k);
              setAviso(null);
            }}
            style={{ border: 0, background: "transparent", padding: "0 0 12px", marginBottom: -1, borderBottom: `2px solid ${tab === k ? C.ink : "transparent"}`, fontFamily: "inherit", fontSize: 15, fontWeight: tab === k ? 700 : 400, color: tab === k ? C.ink : C.muted, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
          >
            {t}
            {n ? <span style={{ minWidth: 22, height: 22, padding: "0 7px", boxSizing: "border-box", borderRadius: 11, background: C.lime, color: C.ink, fontSize: 12, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{n}</span> : null}
          </button>
        ))}
      </div>

      {aviso && (
        <div role={aviso.tone === "error" ? "alert" : "status"} style={{ marginBottom: 16 }}>
          <Notice tone={aviso.tone}>{aviso.text}</Notice>
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={() => { setError(null); cargarEmpresas(); cargarPropuestas(); }} />}

      {tab === "empresas" && (
        <>
          <div className="m-wrap" style={{ display: "flex", gap: 8, marginBottom: 20 }}>
            {(["en_revision", "verificada", "rechazada"] as EstadoEmpresa[]).map((e) => (
              <button key={e} type="button" aria-pressed={estado === e} onClick={() => setEstado(e)} className="ad-pill" style={{ height: 34, padding: "0 14px", borderRadius: 17, border: `1px solid ${estado === e ? C.ink : "#d4d4cd"}`, background: estado === e ? C.ink : "#fff", color: estado === e ? C.off : C.ink, fontFamily: "inherit", fontSize: 13, fontWeight: estado === e ? 600 : 400, cursor: "pointer" }}>
                {ESTADO[e]}
              </button>
            ))}
          </div>
          {!empresas ? (
            <Loading />
          ) : empresas.length === 0 ? (
            <Vacio titulo={estado === "en_revision" ? "Nada por revisar" : `Ninguna ${ESTADO[estado].toLowerCase()}`} texto={estado === "en_revision" ? "Las empresas cuyo correo no coincide con su sitio web llegan aquí para verificarlas a mano." : ""} />
          ) : (
            <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 16 }}>
              {empresas.map((e) => (
                <EmpresaCard key={e.id} e={e} onListo={(t) => { listo(t); cargarEmpresas(); }} onFallo={fallo} />
              ))}
            </div>
          )}
        </>
      )}

      {tab === "habilidades" &&
        (!propuestas ? (
          <Loading />
        ) : propuestas.habilidades.length === 0 ? (
          <Vacio titulo="Ninguna habilidad por revisar" texto="Cuando alguien agrega una habilidad que no está en la lista, aparece aquí. Mientras tanto la puede usar cualquiera que escriba el mismo nombre." />
        ) : (
          <>
            <Explica>
              Aprueba las que estén bien escritas (puedes corregir el nombre), <b>fusiona</b> los duplicados y errores de dedo con la habilidad correcta (quien la usaba se queda con la buena) y rechaza lo que no sea una habilidad.
            </Explica>
            <Tabla>
              {propuestas.habilidades.map((h) => (
                <HabilidadFila key={h.id} h={h} onListo={(t) => { listo(t); cargarPropuestas(); }} onFallo={fallo} />
              ))}
            </Tabla>
          </>
        ))}

      {tab === "valores" &&
        (!propuestas ? (
          <Loading />
        ) : propuestas.valores.length === 0 ? (
          <Vacio titulo="Ningún valor por revisar" texto="Los valores que una empresa agrega con «Otro» en «Cómo es tu empresa» aparecen aquí. Mientras tanto sólo los ve esa empresa." />
        ) : (
          <>
            <Explica>Al aprobarlo, cualquier empresa lo puede elegir. Al rechazarlo, se quita de la empresa que lo usaba.</Explica>
            <Tabla>
              {propuestas.valores.map((v) => (
                <ValorFila key={v.id} v={v} onListo={(t) => { listo(t); cargarPropuestas(); }} onFallo={fallo} />
              ))}
            </Tabla>
          </>
        ))}
    </Page>
  );
}

const ESTADO: Record<EstadoEmpresa, string> = { en_revision: "En revisión", verificada: "Verificadas", rechazada: "Rechazadas" };

/* ─── Empresas ───────────────────────────────────────────────────────────── */

function EmpresaCard({ e, onListo, onFallo }: { e: EmpresaParaRevisar; onListo: (t: string) => void; onFallo: (e: unknown) => void }) {
  const [busy, setBusy] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const accion = async (a: "verificar" | "rechazar") => {
    setBusy(true);
    try {
      await api(`/admin/empresas/${e.id}/${a}`, { method: "POST" });
      onListo(a === "verificar" ? `${e.nombre} quedó verificada. Ya le avisamos a su equipo.` : `${e.nombre} quedó rechazada. Ya le avisamos a su equipo.`);
    } catch (err) {
      onFallo(err);
    } finally {
      setBusy(false);
      setConfirmar(false);
    }
  };
  const sitio = e.sitio_web ? (e.sitio_web.startsWith("http") ? e.sitio_web : `https://${e.sitio_web}`) : null;
  const correo = e.administrador?.correo ?? "";
  const dominioCorreo = correo.split("@")[1] ?? "";
  return (
    <article style={{ background: "#fff", border: `1px solid ${C.border}`, borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em", overflowWrap: "anywhere" }}>{e.nombre}</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: C.muted }}>{[e.industria, e.tamano].filter(Boolean).join(" · ") || "Sin industria ni tamaño"}</p>
        </div>
        <span style={{ flex: "none", fontSize: 12, color: C.muted }}>{hace(e.creada_en)}</span>
      </div>
      <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "6px 14px", fontSize: 14 }}>
        <dt style={dt}>Sitio web</dt>
        <dd style={dd}>{sitio ? <a href={sitio} target="_blank" rel="noreferrer" style={{ color: C.dark, fontWeight: 600 }}>{e.sitio_web}</a> : "—"}</dd>
        <dt style={dt}>Quién la registró</dt>
        <dd style={dd}>{e.administrador ? `${e.administrador.nombre_completo} · ${correo}` : "—"}</dd>
        <dt style={dt}>Correo vs. sitio</dt>
        <dd style={dd}>
          {dominioCorreo && e.sitio_web && e.sitio_web.includes(dominioCorreo) ? (
            <span style={{ color: C.dark, fontWeight: 600 }}>Coinciden ({dominioCorreo})</span>
          ) : (
            <span style={{ color: "#b07800", fontWeight: 600 }}>No coinciden{dominioCorreo ? ` (${dominioCorreo})` : ""}</span>
          )}
        </dd>
        {e.estado_verificacion === "verificada" && (
          <>
            <dt style={dt}>Verificada</dt>
            <dd style={dd}>{e.verificada_en ? fecha(e.verificada_en) : "—"} · {e.metodo_verificacion === "dominio" ? "por su dominio" : "a mano"}</dd>
          </>
        )}
      </dl>
      {e.estado_verificacion !== "verificada" && (
        <div style={{ display: "flex", gap: 8, marginTop: "auto", flexWrap: "wrap" }}>
          <Btn kind="dark" small disabled={busy} onClick={() => accion("verificar")}>Verificar</Btn>
          {e.estado_verificacion === "en_revision" && <Btn kind="danger" small disabled={busy} onClick={() => setConfirmar(true)}>Rechazar</Btn>}
        </div>
      )}
      {confirmar && (
        <Modal
          title={`¿Rechazar a ${e.nombre}?`}
          warning
          onClose={() => setConfirmar(false)}
          footer={
            <>
              <Btn onClick={() => setConfirmar(false)}>Cancelar</Btn>
              <Btn kind="danger" disabled={busy} onClick={() => accion("rechazar")}>Rechazar</Btn>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Su equipo recibe «No pudimos verificar tu empresa» y no puede publicar vacantes. Su dominio de correo queda libre por si la empresa real se registra. Después la puedes verificar si te escriben.</p>
        </Modal>
      )}
    </article>
  );
}

const dt = { margin: 0, color: C.muted, fontSize: 13 } as const;
const dd = { margin: 0, minWidth: 0, overflowWrap: "anywhere" } as const;

/* ─── Habilidades ────────────────────────────────────────────────────────── */

function HabilidadFila({ h, onListo, onFallo }: { h: HabilidadPropuesta; onListo: (t: string) => void; onFallo: (e: unknown) => void }) {
  const [modo, setModo] = useState<"aprobar" | "fusionar" | "rechazar" | null>(null);
  return (
    <li className="ad-row" style={fila}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 16, fontWeight: 700, overflowWrap: "anywhere" }}>{h.nombre}</p>
        <p style={{ margin: "2px 0 0", fontSize: 13, color: C.muted }}>
          {h.tipo === "tecnica" ? "Técnica" : "Blanda"} · {h.propuesto_por_nombre ? `la propuso ${h.propuesto_por_nombre}` : "sin autor"} · {usan(h.lo_usan)}
        </p>
      </div>
      <div style={acciones}>
        <Btn kind="dark" small onClick={() => setModo("aprobar")}>Aprobar</Btn>
        <Btn small onClick={() => setModo("fusionar")}>Fusionar</Btn>
        <Btn kind="danger" small onClick={() => setModo("rechazar")}>Rechazar</Btn>
      </div>
      {modo === "aprobar" && <Aprobar cual="habilidades" id={h.id} nombre={h.nombre} onClose={() => setModo(null)} onListo={onListo} />}
      {modo === "fusionar" && <Fusionar h={h} onClose={() => setModo(null)} onListo={onListo} />}
      {modo === "rechazar" && <Rechazar cual="habilidades" id={h.id} nombre={h.nombre} loUsan={h.lo_usan} onClose={() => setModo(null)} onListo={onListo} onFallo={onFallo} />}
    </li>
  );
}

function Fusionar({ h, onClose, onListo }: { h: HabilidadPropuesta; onClose: () => void; onListo: (t: string) => void }) {
  const [destino, setDestino] = useState<Opcion[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fusionar = async () => {
    if (!destino[0]) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ movidos: number }>(`/admin/propuestas/habilidades/${h.id}/fusionar`, { method: "POST", body: { con: destino[0].id } });
      onListo(`«${h.nombre}» se fusionó con «${destino[0].nombre}»${r.movidos ? ` (${r.movidos} ${r.movidos === 1 ? "cambio" : "cambios"})` : ""}.`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Fusionar «${h.nombre}»`}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancelar</Btn>
          <Btn kind="dark" disabled={busy || !destino[0]} onClick={fusionar}>{busy ? "Fusionando…" : "Fusionar"}</Btn>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Elige la habilidad correcta. Los estudiantes y vacantes que usaban «{h.nombre}» se quedan con ella, y «{h.nombre}» se borra.</p>
        <Field label={`Habilidad ${h.tipo === "tecnica" ? "técnica" : "blanda"} aprobada`} htmlFor="ad-destino">
          <CatalogPicker id="ad-destino" catalogo="habilidades" extra={`&tipo=${h.tipo}`} value={destino} onChange={(v) => setDestino(v.filter((x) => x.id !== h.id).slice(-1))} placeholder="Busca, p. ej. Excel" />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Modal>
  );
}

/* ─── Valores ────────────────────────────────────────────────────────────── */

function ValorFila({ v, onListo, onFallo }: { v: ValorPropuesto; onListo: (t: string) => void; onFallo: (e: unknown) => void }) {
  const [modo, setModo] = useState<"aprobar" | "rechazar" | null>(null);
  return (
    <li className="ad-row" style={fila}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 16, fontWeight: 700, overflowWrap: "anywhere" }}>{v.nombre}</p>
        <p style={{ margin: "2px 0 0", fontSize: 13, color: C.muted }}>
          {[v.empresa, v.propuesto_por_nombre && `lo propuso ${v.propuesto_por_nombre}`].filter(Boolean).join(" · ") || "Sin autor"} · {usan(v.lo_usan)}
        </p>
      </div>
      <div style={acciones}>
        <Btn kind="dark" small onClick={() => setModo("aprobar")}>Aprobar</Btn>
        <Btn kind="danger" small onClick={() => setModo("rechazar")}>Rechazar</Btn>
      </div>
      {modo === "aprobar" && <Aprobar cual="valores" id={v.id} nombre={v.nombre} onClose={() => setModo(null)} onListo={onListo} />}
      {modo === "rechazar" && <Rechazar cual="valores" id={v.id} nombre={v.nombre} loUsan={v.lo_usan} onClose={() => setModo(null)} onListo={onListo} onFallo={onFallo} />}
    </li>
  );
}

/* ─── Aprobar (con el nombre corregido) y rechazar ───────────────────────── */

function Aprobar({ cual, id, nombre: original, onClose, onListo }: { cual: "habilidades" | "valores"; id: number; nombre: string; onClose: () => void; onListo: (t: string) => void }) {
  const [nombre, setNombre] = useState(original);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const aprobar = async () => {
    setBusy(true);
    setError(null);
    try {
      const n = nombre.trim();
      await api(`/admin/propuestas/${cual}/${id}/aprobar`, { method: "POST", body: n && n !== original ? { nombre: n } : {} });
      onListo(`«${n || original}» quedó aprobada: ya sale en la lista para todos.`);
    } catch (e) {
      setError(fieldErrors(e).nombre ?? errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Aprobar «${original}»`}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancelar</Btn>
          <Btn kind="dark" disabled={busy || !nombre.trim()} onClick={aprobar}>{busy ? "Aprobando…" : "Aprobar"}</Btn>
        </>
      }
    >
      <Field label="Nombre" htmlFor="ad-nombre" error={error} hint="Corrígelo si hace falta (mayúsculas, acentos). Así lo verán todos.">
        <input id="ad-nombre" className="ui-in" maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </Field>
    </Modal>
  );
}

function Rechazar({ cual, id, nombre, loUsan, onClose, onListo, onFallo }: { cual: "habilidades" | "valores"; id: number; nombre: string; loUsan: number; onClose: () => void; onListo: (t: string) => void; onFallo: (e: unknown) => void }) {
  const [busy, setBusy] = useState(false);
  const rechazar = async () => {
    setBusy(true);
    try {
      const r = await api<{ quitados: number }>(`/admin/propuestas/${cual}/${id}/rechazar`, { method: "POST" });
      onListo(`«${nombre}» se rechazó${r.quitados ? ` y se quitó de ${r.quitados === 1 ? "1 perfil o vacante" : `${r.quitados} perfiles o vacantes`}` : ""}.`);
    } catch (e) {
      onFallo(e);
      onClose();
    }
  };
  return (
    <Modal
      title={`¿Rechazar «${nombre}»?`}
      warning
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancelar</Btn>
          <Btn kind="danger" disabled={busy} onClick={rechazar}>{busy ? "Rechazando…" : "Rechazar"}</Btn>
        </>
      }
    >
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
        Se borra{loUsan ? ` y se quita de ${usan(loUsan)}` : ""}.{cual === "habilidades" ? " Si es un duplicado o un error de dedo, mejor fusiónala: así nadie la pierde." : ""}
      </p>
    </Modal>
  );
}

/* ─── Piezas ─────────────────────────────────────────────────────────────── */

const usan = (n: number) => (n === 0 ? "nadie la usa" : n === 1 ? "1 perfil o vacante" : `${n} perfiles o vacantes`);
const fila = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: 16, padding: "14px 4px", borderBottom: `1px solid ${C.border}` } as const;
const acciones = { display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" } as const;

function Tabla({ children }: { children: ReactNode }) {
  return <ul style={{ margin: 0, padding: 0, listStyle: "none", background: "#fff", border: `1px solid ${C.border}`, borderRadius: 20, paddingInline: 16 }}>{children}</ul>;
}

function Explica({ children }: { children: ReactNode }) {
  return <p style={{ margin: "0 0 16px", maxWidth: 720, fontSize: 14, lineHeight: 1.55, color: C.muted }}>{children}</p>;
}

function Vacio({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div style={{ padding: "48px 24px", border: "1px dashed #c9c9c3", borderRadius: 20, textAlign: "center" }}>
      <p style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em" }}>{titulo}</p>
      {texto && <p style={{ margin: "8px auto 0", maxWidth: 460, fontSize: 14, lineHeight: 1.5, color: C.muted }}>{texto}</p>}
    </div>
  );
}

const ADMIN_CSS = `
.ad-salir:hover { background: rgba(245,245,240,0.08) !important; }
.ad-pill:hover { border-color: #0d0d0d !important; }
@media (max-width: 760px) {
  .ad-row { grid-template-columns: 1fr !important; }
  .ad-row > div:last-child { justify-content: flex-start !important; }
}
`;
