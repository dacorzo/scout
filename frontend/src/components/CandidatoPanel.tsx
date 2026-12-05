"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { api, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { DOCUMENTO, dinero, fecha, fechaHora, hace, iniciales, MODALIDAD } from "@/lib/format";
import type { DocumentoEnviado, Entrevista, Nota, Postulacion } from "@/lib/types";
import { Badge, Btn, C, ErrorBox, H2, Loading, Notice } from "@/components/ui";
import { PasoModal, type Paso } from "@/components/Pasos";

/**
 * Ficha de una postulación (D15–D17): todo sale de GET /reclutador/postulaciones/{id}. Los documentos se abren
 * con una liga temporal pedida justo antes de abrirlos. Notas compartidas o privadas, con respuestas.
 */
export default function CandidatoPanel({ postulacionId, onClose, onChanged }: { postulacionId: number; onClose: () => void; onChanged: () => void }) {
  const s = useReady();
  const [p, setP] = useState<Postulacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [paso, setPaso] = useState<Paso | null>(null);
  const [respaldo, setRespaldo] = useState<{ url: string; nombre: string } | null>(null);

  const load = useCallback(() => {
    setError(null);
    return api<Postulacion>(`/reclutador/postulaciones/${postulacionId}`)
      .then((x) => {
        setP(x);
        return x;
      })
      .catch((e) => {
        setError(errorMessage(e));
        return null;
      });
  }, [postulacionId]);
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !paso && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, paso]);

  const accion = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg(null);
    try {
      await fn();
      await load();
      onChanged();
      if (ok) setMsg({ tone: "ok", text: ok });
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    }
  };

  /** D17: la liga dura 10 minutos, así que se pide de nuevo justo antes de abrir. */
  const abrir = async (doc: DocumentoEnviado, descargar: boolean) => {
    setMsg(null);
    setRespaldo(null);
    try {
      const fresca = await api<Postulacion>(`/reclutador/postulaciones/${postulacionId}`);
      const liga = fresca.documentos.find((d) => d.tipo === doc.tipo)?.liga?.url;
      if (!liga) return setMsg({ tone: "error", text: "No pudimos abrir el documento. Inténtalo de nuevo." });
      const url = descargar ? `${liga}${liga.includes("?") ? "&" : "?"}download=${encodeURIComponent(doc.nombre_archivo)}` : liga;
      // Si el navegador bloquea la ventana, queda un enlace para abrirlo a mano
      const w = window.open(url, "_blank");
      if (w) w.opener = null;
      else setRespaldo({ url, nombre: doc.nombre_archivo });
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    }
  };

  const est = p?.estado;
  const botones: [Paso, string, "dark" | "danger" | "secondary"][] = !p
    ? []
    : est === "interesado"
      ? [["invitar", "Invitar a aplicar", "dark"], ["rechazar", "Rechazar", "danger"]]
      : est === "invitado"
        ? [["rechazar", "Rechazar", "danger"]]
        : est === "aplico"
          ? [["entrevista", "Mandar liga de entrevista", "dark"], ["rechazar", "Rechazar", "danger"]]
          : est === "entrevista"
            ? [["oferta", "Hacer oferta", "dark"], ["entrevista", "Otra entrevista", "secondary"], ["rechazar", "Rechazar", "danger"]]
            : est === "oferta" && p.oferta?.estado === "pendiente"
              ? [["retirar_oferta", "Retirar oferta", "danger"]]
              : [];

  return (
    <div onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ position: "fixed", inset: 0, zIndex: 150, background: "rgba(13,13,13,0.35)" }}>
      <aside role="dialog" aria-modal="true" aria-label={p ? `Candidato: ${p.estudiante.nombre_completo}` : "Candidato"} style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: "min(680px, 100vw)", background: C.off, color: C.ink, boxShadow: "-16px 0 40px rgba(0,0,0,0.2)", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "16px 20px", display: "flex", justifyContent: "flex-end" }}>
          <button type="button" onClick={onClose} aria-label="Cerrar" style={{ width: 36, height: 36, border: 0, borderRadius: "50%", background: "#e8e8e3", fontSize: 18 }}>×</button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "0 24px 32px" }}>
          {error && <ErrorBox message={error} onRetry={load} />}
          {!p && !error && <Loading />}
          {p && s && (
            <>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <span aria-hidden style={{ width: 56, height: 56, flex: "none", borderRadius: "50%", background: C.forest, color: C.lime, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 18, overflow: "hidden" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.estudiante.foto_url ? <img src={p.estudiante.foto_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : iniciales(p.estudiante.nombre_completo)}
                </span>
                <div style={{ minWidth: 0 }}>
                  <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1 }}>{p.estudiante.nombre_completo}</h2>
                  <p style={{ margin: "4px 0 0", fontSize: 14, color: C.muted }}>{[p.estudiante.universidad, p.estudiante.carrera, p.estudiante.semestre ? `${p.estudiante.semestre}.º semestre` : null].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
              <div className="m-wrap" style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "14px 0" }}>
                <Badge tone="dark">{p.etiqueta_reclutador}</Badge>
                {p.porcentaje_match != null && <Badge tone={p.compatibilidad === "alta" ? "ok" : p.compatibilidad === "media" ? "warn" : "neutral"}>{p.porcentaje_match}% de match</Badge>}
                {p.es_super_like && <Badge tone="warn">★ Super like</Badge>}
                {!p.revisada_en && <Badge>Sin revisar</Badge>}
              </div>
              <p style={{ margin: "0 0 14px", fontSize: 13, color: C.muted }}>
                {p.vacante.titulo} · en el proceso desde {fecha(p.creada_en)}
                {p.estado === "invitado" && p.invitacion_vence && <> · la invitación vence el {fecha(p.invitacion_vence)}</>}
              </p>
              <div className="m-wrap" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                {botones.map(([k, t, kind]) => (
                  <Btn key={k + t} kind={kind} small onClick={() => setPaso(k)}>{t}</Btn>
                ))}
                {!p.revisada_en && <Btn small onClick={() => accion(() => api(`/reclutador/postulaciones/${p.id}/revisada`, { method: "POST" }), "Marcada como revisada.")}>Marcar como revisada</Btn>}
                <Link href={`/recruiter/candidates/${p.estudiante.id}?vacante=${p.vacante_id}`} style={{ alignSelf: "center", fontSize: 13, fontWeight: 600, color: C.forest }}>Ver perfil completo →</Link>
              </div>
              {msg && <div style={{ marginBottom: 14 }}><Notice tone={msg.tone}>{msg.text}</Notice></div>}
              {respaldo && (
                <div style={{ marginBottom: 14 }}>
                  <Notice>
                    Tu navegador bloqueó la ventana.{" "}
                    <a href={respaldo.url} target="_blank" rel="noreferrer" style={{ color: C.forest, fontWeight: 700 }}>Abrir {respaldo.nombre}</a> (la liga dura 10 minutos)
                  </Notice>
                </div>
              )}

              {(p.motivo || p.nota_empresa) && (
                <Seccion titulo="Lo que escribió">
                  {p.motivo && <Cita label={p.es_super_like ? "Por qué le interesa (super like)" : "Por qué le interesa"} texto={p.motivo} />}
                  {p.nota_empresa && <Cita label="Nota al aplicar" texto={p.nota_empresa} />}
                </Seccion>
              )}

              {p.estado === "rechazado" && (p.motivo_rechazo || p.mensaje_rechazo) && (
                <Seccion titulo="Rechazo">
                  {p.motivo_rechazo && <Cita label="Motivo (interno)" texto={p.motivo_rechazo} />}
                  {p.mensaje_rechazo && <Cita label="Mensaje que recibió" texto={p.mensaje_rechazo} />}
                </Seccion>
              )}

              <Seccion titulo="Documentos">
                {p.documentos.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 14, color: C.muted }}>{p.aplico_en ? "No mandó documentos." : "Todavía no aplica: los documentos llegan con su aplicación."}</p>
                ) : (
                  <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                    {p.documentos.map((d) => (
                      <li key={d.tipo} className="m-wrap" style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 0", borderBottom: `1px solid ${C.border}`, flexWrap: "wrap" }}>
                        <span style={{ flex: 1, minWidth: 160 }}>
                          <strong style={{ fontSize: 14 }}>{DOCUMENTO[d.tipo] ?? d.nombre}</strong>
                          <span style={{ display: "block", fontSize: 12, color: C.muted }}>
                            {d.nombre_archivo} · {d.estado_revision === "aprobado" ? "Aprobado" : d.estado_revision === "requiere_cambios" ? "Pediste cambios" : "Sin revisar"}
                            {d.revisado_por_nombre && ` por ${d.revisado_por_nombre}`}
                          </span>
                        </span>
                        <Btn small onClick={() => abrir(d, false)}>Ver</Btn>
                        <Btn small onClick={() => abrir(d, true)}>Descargar</Btn>
                        {d.estado_revision !== "aprobado" && <Btn small kind="ghost" onClick={() => accion(() => api(`/reclutador/postulaciones/${p.id}/documentos/${d.tipo}/revision`, { method: "PUT", body: { estado: "aprobado" } }), "Documento aprobado.")}>Aprobar</Btn>}
                        {d.estado_revision !== "requiere_cambios" && <Btn small kind="ghost" onClick={() => accion(() => api(`/reclutador/postulaciones/${p.id}/documentos/${d.tipo}/revision`, { method: "PUT", body: { estado: "requiere_cambios" } }), "Le avisamos que pediste cambios.")}>Pedir cambios</Btn>}
                      </li>
                    ))}
                  </ul>
                )}
              </Seccion>

              {p.respuestas.length > 0 && (
                <Seccion titulo="Respuestas">
                  {p.respuestas.map((r) => (
                    <Cita key={r.pregunta_id} label={`${r.pregunta}${r.privada ? " (privada)" : ""}`} texto={r.texto ?? (r.si_no === null ? r.opcion ?? "Sin respuesta" : r.si_no ? "Sí" : "No")} />
                  ))}
                </Seccion>
              )}

              {p.entrevistas.length > 0 && (
                <Seccion titulo="Entrevistas">
                  {p.entrevistas.map((e) => (
                    <EntrevistaFila key={e.id} e={e} onAccion={(estado) => accion(() => api(`/reclutador/entrevistas/${e.id}`, { method: "PATCH", body: { estado } }), estado === "realizada" ? "Entrevista marcada como realizada." : "Entrevista cancelada.")} />
                  ))}
                </Seccion>
              )}

              {p.oferta && (
                <Seccion titulo="Oferta">
                  <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", fontSize: 14 }}>
                    <dt style={{ color: C.muted }}>Estado</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>{{ pendiente: "Esperando respuesta", aceptada: "Aceptada", rechazada: "La rechazó", vencida: "Venció" }[p.oferta.estado]}</dd>
                    <dt style={{ color: C.muted }}>Sueldo</dt>
                    <dd style={{ margin: 0 }}>{dinero(p.oferta.sueldo_mensual)} al mes, pago {p.oferta.frecuencia_pago}</dd>
                    <dt style={{ color: C.muted }}>Inicio</dt>
                    <dd style={{ margin: 0 }}>{fecha(p.oferta.fecha_inicio)} · {p.oferta.duracion_meses} meses{p.oferta.horas_por_semana ? ` · ${p.oferta.horas_por_semana} h/sem` : ""}{p.oferta.modalidad ? ` · ${MODALIDAD[p.oferta.modalidad]}` : ""}</dd>
                    <dt style={{ color: C.muted }}>Responde antes del</dt>
                    <dd style={{ margin: 0 }}>{fecha(p.oferta.responder_antes_de)}</dd>
                  </dl>
                  {p.oferta.mensaje && <Cita label="Mensaje" texto={p.oferta.mensaje} />}
                </Seccion>
              )}

              <Notas p={p} yo={s.yo.usuario_id} onChanged={load} />

              <Seccion titulo="Historial">
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
                  {p.historial.map((h, i) => (
                    <li key={i}>
                      <strong>{h.estado_anterior ? `${etiqueta(h.estado_anterior)} → ${etiqueta(h.estado)}` : etiqueta(h.estado)}</strong> · {fechaHora(h.cambiado_en)}
                      {h.cambiado_por_nombre && ` · ${h.cambiado_por_nombre}`}
                      {h.mensaje && <span style={{ color: C.muted }}> — {h.mensaje}</span>}
                    </li>
                  ))}
                </ol>
              </Seccion>
            </>
          )}
        </div>
      </aside>
      {paso && p && (
        <PasoModal
          paso={paso}
          quien={{ postulacionId: p.id, estudianteId: p.estudiante.id, nombre: p.estudiante.nombre_completo, vacanteId: p.vacante_id, ofertaId: p.oferta?.id }}
          onClose={() => setPaso(null)}
          onDone={(nueva) => {
            setPaso(null);
            if (nueva) setP(nueva);
            load();
            onChanged();
            setMsg({ tone: "ok", text: "Listo." });
          }}
        />
      )}
    </div>
  );
}

/** Etiquetas del historial: el backend manda la del estado actual; para los anteriores se usa la misma tabla (G2). */
const G2: Record<string, string> = { interesado: "Mostró interés", invitado: "Invitado a aplicar", aplico: "Aplicó", entrevista: "Entrevista", oferta: "Oferta", contratado: "Contratado", rechazado: "Rechazado", declinado: "Declinó", retirado: "Se retiró" };
const etiqueta = (e: string) => G2[e] ?? e;

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 22 }}>
      <H2 style={{ fontSize: 16, marginBottom: 8 }}>{titulo}</H2>
      {children}
    </section>
  );
}

function Cita({ label, texto }: { label: string; texto: string }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <p style={{ margin: 0, fontSize: 12, color: C.muted }}>{label}</p>
      <p style={{ margin: "2px 0 0", fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{texto}</p>
    </div>
  );
}

function EntrevistaFila({ e, onAccion }: { e: Entrevista; onAccion: (estado: "realizada" | "cancelada") => void }) {
  const estado = { por_agendar: "Por agendar", agendada: "Agendada", realizada: "Realizada", cancelada: "Cancelada" }[e.estado];
  return (
    <div className="m-wrap" style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 0", borderBottom: `1px solid ${C.border}`, flexWrap: "wrap" }}>
      <span style={{ flex: 1, minWidth: 180, fontSize: 14 }}>
        <strong>{estado}</strong>
        {e.inicia_en && <> · {fechaHora(e.inicia_en)}</>}
        {e.duracion_min && <> · {e.duracion_min} min</>}
        {e.enlace_agenda && (
          <span style={{ display: "block", fontSize: 12 }}>
            Liga para agendar: <a href={e.enlace_agenda} target="_blank" rel="noreferrer" style={{ color: C.forest }}>{e.enlace_agenda}</a>
          </span>
        )}
        {e.enlace && (
          <span style={{ display: "block", fontSize: 12 }}>
            Videollamada: <a href={e.enlace} target="_blank" rel="noreferrer" style={{ color: C.forest }}>{e.enlace}</a>
          </span>
        )}
      </span>
      {(e.estado === "agendada" || e.estado === "por_agendar") && (
        <>
          {e.estado === "agendada" && <Btn small onClick={() => onAccion("realizada")}>Marcar realizada</Btn>}
          <Btn small kind="ghost" onClick={() => onAccion("cancelada")}>Cancelar</Btn>
        </>
      )}
    </div>
  );
}

function Notas({ p, yo, onChanged }: { p: Postulacion; yo: string; onChanged: () => void }) {
  const [texto, setTexto] = useState("");
  const [compartir, setCompartir] = useState(true);
  const [respuesta, setRespuesta] = useState<Nota | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const raiz = p.notas.filter((n) => !n.respuesta_a);
  const respuestas = (id: number) => p.notas.filter((n) => n.respuesta_a === id);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/reclutador/postulaciones/${p.id}/notas`, { method: "POST", body: { texto: texto.trim(), compartida_con_equipo: respuesta ? respuesta.compartida_con_equipo : compartir, respuesta_a: respuesta?.id ?? null } });
      setTexto("");
      setRespuesta(null);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const borrar = async (n: Nota) => {
    setError(null);
    try {
      await api(`/reclutador/notas/${n.id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const una = (n: Nota, sub = false) => (
    <div key={n.id} data-testid={`nota-${n.id}`} style={{ marginLeft: sub ? 22 : 0, padding: "10px 12px", marginBottom: 8, borderRadius: 10, background: "#fff", border: `1px solid ${C.border}` }}>
      <p style={{ margin: 0, fontSize: 12, color: C.muted }}>
        <strong style={{ color: C.ink }}>{n.autor_nombre}</strong> · {hace(n.creada_en)} · {n.compartida_con_equipo ? "Compartida con el equipo" : "Privada"}
      </p>
      <p style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{n.texto}</p>
      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
        {!sub && <Btn small kind="ghost" onClick={() => setRespuesta(n)}>Responder</Btn>}
        {n.autor_id === yo && <Btn small kind="ghost" onClick={() => borrar(n)}>Borrar</Btn>}
      </div>
    </div>
  );

  return (
    <Seccion titulo="Notas del equipo">
      <p style={{ margin: "0 0 10px", fontSize: 12, color: C.muted }}>El estudiante nunca ve las notas.</p>
      {raiz.length === 0 && <p style={{ margin: "0 0 10px", fontSize: 14, color: C.muted }}>Todavía no hay notas.</p>}
      {raiz.map((n) => (
        <div key={n.id}>
          {una(n)}
          {respuestas(n.id).map((r) => una(r, true))}
        </div>
      ))}
      <form onSubmit={enviar} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
        {respuesta && (
          <p style={{ margin: 0, fontSize: 12, color: C.muted }}>
            Respondiendo a {respuesta.autor_nombre} ·{" "}
            <button type="button" onClick={() => setRespuesta(null)} style={{ border: 0, background: "none", padding: 0, color: C.forest, fontSize: 12, cursor: "pointer" }}>cancelar</button>
          </p>
        )}
        <textarea aria-label="Nueva nota" className="ui-in" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={respuesta ? "Tu respuesta" : "Escribe una nota"} style={{ boxSizing: "border-box", width: "100%", padding: "10px 12px", border: `1.5px solid ${C.border}`, borderRadius: 10, fontSize: 14, fontFamily: "inherit" }} />
        <div className="m-wrap" style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {!respuesta && (
            <label style={{ fontSize: 13 }}>
              <input type="checkbox" checked={compartir} onChange={(e) => setCompartir(e.target.checked)} /> Compartir con mi equipo
            </label>
          )}
          <span style={{ flex: 1 }} />
          <Btn small kind="dark" type="submit" disabled={busy || !texto.trim()}>{respuesta ? "Responder" : "Guardar nota"}</Btn>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </form>
    </Seccion>
  );
}
