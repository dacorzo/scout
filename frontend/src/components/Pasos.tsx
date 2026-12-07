"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { conZonaMx, hoyMx, masDias, MODALIDAD } from "@/lib/format";
import type { Modalidad, Postulacion } from "@/lib/types";
import { Btn, C, Field, inputStyle, Modal, Notice } from "@/components/ui";

/**
 * Las ventanas de cada paso del proceso (D15, D16). Cada una llama a la llamada de su paso; si el backend
 * no lo permite, se muestra su mensaje tal cual y se marcan sus campos.
 */

export type Paso = "invitar" | "entrevista" | "oferta" | "rechazar" | "retirar_oferta";
export type Quien = { postulacionId?: number; estudianteId: string; nombre: string; vacanteId: number; ofertaId?: number };

function useEnvio(onDone: (p: Postulacion | null) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const enviar = async (fn: () => Promise<Postulacion | null>) => {
    setBusy(true);
    setError(null);
    setCampos({});
    try {
      onDone(await fn());
    } catch (e) {
      setError(errorMessage(e));
      setCampos(fieldErrors(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, campos, enviar };
}

function Pie({ onClose, busy, texto, kind = "dark" }: { onClose: () => void; busy: boolean; texto: string; kind?: "dark" | "danger" }) {
  return (
    <>
      <Btn onClick={onClose} disabled={busy}>Cancelar</Btn>
      <Btn kind={kind} type="submit" form="paso-form" disabled={busy}>{busy ? "Enviando…" : texto}</Btn>
    </>
  );
}

const inp = (bad?: string) => ({ ...inputStyle, borderColor: bad ? C.red : C.border });

export function PasoModal({ paso, quien, onClose, onDone }: { paso: Paso; quien: Quien; onClose: () => void; onDone: (p: Postulacion | null) => void }) {
  const { busy, error, campos, enviar } = useEnvio(onDone);
  const pid = quien.postulacionId;
  let title: ReactNode = "";
  let body: ReactNode = null;
  let boton = "";
  let kind: "dark" | "danger" = "dark";
  let submit: () => Promise<Postulacion | null> = async () => null;

  // Invitar
  const [vence, setVence] = useState(masDias(hoyMx(), 7));
  // Entrevista
  const [agenda, setAgenda] = useState("");
  const [hora, setHora] = useState("");
  const [duracion, setDuracion] = useState("30");
  const [modalidadE, setModalidadE] = useState<"videollamada" | "presencial" | "telefono">("videollamada");
  const [enlace, setEnlace] = useState("");
  const [mensajeE, setMensajeE] = useState("");
  const [preparacion, setPreparacion] = useState("");
  const [anteriores, setAnteriores] = useState<{ mensaje: string | null; preparacion: string | null }[]>([]);
  // Los mensajes que la empresa ya mandó, para reusarlos
  useEffect(() => {
    if (paso !== "entrevista") return;
    api<{ mensaje: string | null; preparacion: string | null }[]>("/reclutador/mensajes-de-entrevista").then(setAnteriores).catch(() => setAnteriores([]));
  }, [paso]);
  // Oferta
  const [sueldo, setSueldo] = useState("");
  const [frecuencia, setFrecuencia] = useState("quincenal");
  const [inicio, setInicio] = useState("");
  const [meses, setMeses] = useState("6");
  const [horas, setHoras] = useState("");
  const [modalidad, setModalidad] = useState<Modalidad | "">("");
  const [mensaje, setMensaje] = useState("");
  const [antes, setAntes] = useState(masDias(hoyMx(), 5));
  // Rechazo
  const [motivo, setMotivo] = useState("");
  const [mensajeR, setMensajeR] = useState("");

  if (paso === "invitar") {
    title = `Invitar a ${quien.nombre} a aplicar`;
    boton = "Mandar invitación";
    submit = () => api<Postulacion>(`/reclutador/vacantes/${quien.vacanteId}/invitar`, { method: "POST", body: { estudiante_id: quien.estudianteId, invitacion_vence: vence } });
    body = (
      <>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Le llega una notificación para que mande su aplicación. Si no había mostrado interés en esta vacante, usa una invitación de tu cupo del mes.</p>
        <Field label="Tiene hasta" htmlFor="p-vence" error={campos.invitacion_vence}>
          <input id="p-vence" type="date" className="ui-in" min={hoyMx()} value={vence} onChange={(e) => setVence(e.target.value)} style={inp(campos.invitacion_vence)} />
        </Field>
      </>
    );
  } else if (paso === "entrevista") {
    title = `Entrevista con ${quien.nombre}`;
    boton = "Mandar";
    submit = () =>
      api<Postulacion>(`/reclutador/postulaciones/${pid}/entrevista`, {
        method: "POST",
        body: { enlace_agenda: agenda.trim() || null, inicia_en: hora ? conZonaMx(hora) : null, duracion_min: Number(duracion) || 30, modalidad: modalidadE, enlace: enlace.trim() || null, mensaje: mensajeE.trim() || null, preparacion: preparacion.trim() || null },
      });
    body = (
      <>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Manda tu liga para agendar (Calendly, Google Calendar…) para que elija la hora, o pon la hora si ya la acordaron.</p>
        <Field label="Liga para agendar" htmlFor="p-agenda" error={campos.enlace_agenda} hint="Ej. https://calendly.com/tu-equipo/entrevista">
          <input id="p-agenda" type="url" className="ui-in" value={agenda} onChange={(e) => setAgenda(e.target.value)} placeholder="https://…" style={inp(campos.enlace_agenda)} />
        </Field>
        <Field label="O la hora (hora de la Ciudad de México)" htmlFor="p-hora" error={campos.inicia_en}>
          <input id="p-hora" type="datetime-local" className="ui-in" value={hora} onChange={(e) => setHora(e.target.value)} style={inp(campos.inicia_en)} />
        </Field>
        <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Duración (minutos)" htmlFor="p-dur" error={campos.duracion_min}>
            <input id="p-dur" type="number" min={5} max={480} className="ui-in" value={duracion} onChange={(e) => setDuracion(e.target.value)} style={inp(campos.duracion_min)} />
          </Field>
          <Field label="Modalidad" htmlFor="p-modE">
            <select id="p-modE" className="ui-in" value={modalidadE} onChange={(e) => setModalidadE(e.target.value as typeof modalidadE)} style={inputStyle}>
              <option value="videollamada">Videollamada</option>
              <option value="presencial">Presencial</option>
              <option value="telefono">Teléfono</option>
            </select>
          </Field>
        </div>
        <Field label="Liga de la videollamada (opcional)" htmlFor="p-enlace" error={campos.enlace}>
          <input id="p-enlace" type="url" className="ui-in" value={enlace} onChange={(e) => setEnlace(e.target.value)} placeholder="https://meet.google.com/…" style={inp(campos.enlace)} />
        </Field>
        {anteriores.length > 0 && (
          <Field label="Usar un mensaje anterior" htmlFor="p-anterior" hint="Llena el mensaje y la preparación con uno que ya mandaste; puedes cambiarlos.">
            <select
              id="p-anterior"
              className="ui-in"
              value=""
              onChange={(e) => {
                const x = anteriores[Number(e.target.value)];
                if (!x) return;
                setMensajeE(x.mensaje ?? "");
                setPreparacion(x.preparacion ?? "");
              }}
              style={inputStyle}
            >
              <option value="">Elige uno…</option>
              {anteriores.map((x, i) => (
                <option key={i} value={i}>{(x.mensaje ?? x.preparacion ?? "").slice(0, 80)}{(x.mensaje ?? x.preparacion ?? "").length > 80 ? "…" : ""}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Mensaje para el estudiante (opcional)" htmlFor="p-msgE" error={campos.mensaje} hint="Lo ve en su pantalla de Entrevista. Ej. qué van a platicar y con quién.">
          <textarea id="p-msgE" rows={3} maxLength={1000} className="ui-in" value={mensajeE} onChange={(e) => setMensajeE(e.target.value)} placeholder={`¡Hola, ${quien.nombre.split(" ")[0]}! Nos encantó tu perfil…`} style={{ ...inp(campos.mensaje), height: "auto", padding: "10px 12px" }} />
        </Field>
        <Field label="Para prepararse (opcional)" htmlFor="p-prep" error={campos.preparacion} hint="Una idea por renglón; el estudiante las ve como lista.">
          <textarea id="p-prep" rows={3} maxLength={1000} className="ui-in" value={preparacion} onChange={(e) => setPreparacion(e.target.value)} placeholder={"Repasa la vacante\nTen lista una pregunta para el equipo\nConéctate 5 min antes"} style={{ ...inp(campos.preparacion), height: "auto", padding: "10px 12px" }} />
        </Field>
      </>
    );
  } else if (paso === "oferta") {
    title = `Oferta para ${quien.nombre}`;
    boton = "Mandar oferta";
    submit = () =>
      api<Postulacion>(`/reclutador/postulaciones/${pid}/oferta`, {
        method: "POST",
        body: {
          sueldo_mensual: sueldo === "" ? null : Number(sueldo),
          frecuencia_pago: frecuencia,
          fecha_inicio: inicio || null,
          duracion_meses: meses === "" ? null : Number(meses),
          horas_por_semana: horas === "" ? null : Number(horas),
          modalidad: modalidad || null,
          mensaje: mensaje.trim() || null,
          responder_antes_de: antes || null,
        },
      });
    body = (
      <>
        <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Sueldo mensual (MXN)" htmlFor="p-sueldo" error={campos.sueldo_mensual}>
            <input id="p-sueldo" type="number" inputMode="numeric" min={0} step={500} className="ui-in" value={sueldo} onChange={(e) => setSueldo(e.target.value)} placeholder="Ej. 15000" style={inp(campos.sueldo_mensual)} />
          </Field>
          <Field label="Se paga" htmlFor="p-frec" error={campos.frecuencia_pago}>
            <select id="p-frec" className="ui-in" value={frecuencia} onChange={(e) => setFrecuencia(e.target.value)} style={inputStyle}>
              <option value="quincenal">Cada quincena</option>
              <option value="mensual">Cada mes</option>
              <option value="semanal">Cada semana</option>
            </select>
          </Field>
          <Field label="Fecha de inicio" htmlFor="p-inicio" error={campos.fecha_inicio}>
            <input id="p-inicio" type="date" className="ui-in" min={hoyMx()} value={inicio} onChange={(e) => setInicio(e.target.value)} style={inp(campos.fecha_inicio)} />
          </Field>
          <Field label="Duración (meses)" htmlFor="p-meses" error={campos.duracion_meses}>
            <input id="p-meses" type="number" min={1} max={60} className="ui-in" value={meses} onChange={(e) => setMeses(e.target.value)} style={inp(campos.duracion_meses)} />
          </Field>
          <Field label="Horas por semana (opcional)" htmlFor="p-horas" error={campos.horas_por_semana}>
            <input id="p-horas" type="number" min={1} max={60} className="ui-in" value={horas} onChange={(e) => setHoras(e.target.value)} style={inp(campos.horas_por_semana)} />
          </Field>
          <Field label="Modalidad (opcional)" htmlFor="p-mod" error={campos.modalidad}>
            <select id="p-mod" className="ui-in" value={modalidad} onChange={(e) => setModalidad(e.target.value as Modalidad | "")} style={inputStyle}>
              <option value="">La de la vacante</option>
              {(Object.keys(MODALIDAD) as Modalidad[]).map((m) => (
                <option key={m} value={m}>{MODALIDAD[m]}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Tiene que responder antes del" htmlFor="p-antes" error={campos.responder_antes_de}>
          <input id="p-antes" type="date" className="ui-in" min={hoyMx()} value={antes} onChange={(e) => setAntes(e.target.value)} style={inp(campos.responder_antes_de)} />
        </Field>
        <Field label="Mensaje para el estudiante (opcional)" htmlFor="p-msg" error={campos.mensaje}>
          <textarea id="p-msg" rows={3} className="ui-in" value={mensaje} onChange={(e) => setMensaje(e.target.value)} style={{ ...inp(campos.mensaje), height: "auto", padding: "10px 12px" }} />
        </Field>
      </>
    );
  } else if (paso === "rechazar") {
    title = `Rechazar a ${quien.nombre}`;
    boton = "Rechazar";
    kind = "danger";
    submit = () => api<Postulacion>(`/reclutador/postulaciones/${pid}/rechazar`, { method: "POST", body: { motivo: motivo.trim(), mensaje: mensajeR.trim() } });
    body = (
      <>
        <Field label="Motivo (interno: sólo lo ve tu equipo)" htmlFor="p-motivo" error={campos.motivo}>
          <input id="p-motivo" className="ui-in" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Buscamos más experiencia en SQL" style={inp(campos.motivo)} />
        </Field>
        <Field label="Mensaje para el estudiante" htmlFor="p-mensaje" error={campos.mensaje} hint="Obligatorio. Le llega como notificación: dile con cariño por qué no sigue y, si puedes, qué mejorar.">
          <textarea id="p-mensaje" rows={3} className="ui-in" required maxLength={500} value={mensajeR} onChange={(e) => setMensajeR(e.target.value)} placeholder="Gracias por tu interés. Esta vez…" style={{ ...inp(campos.mensaje), height: "auto", padding: "10px 12px" }} />
        </Field>
      </>
    );
  } else {
    title = `¿Retirar la oferta a ${quien.nombre}?`;
    boton = "Retirar oferta";
    kind = "danger";
    submit = () => api<Postulacion>(`/reclutador/ofertas/${quien.ofertaId}`, { method: "DELETE" });
    body = <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>La oferta se borra y la postulación regresa a Entrevista.</p>;
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    enviar(submit);
  };

  return (
    <Modal title={title} onClose={onClose} warning={kind === "danger"} footer={<Pie onClose={onClose} busy={busy} texto={boton} kind={kind} />}>
      <form id="paso-form" onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {body}
        {error && <Notice tone="error">{error}</Notice>}
      </form>
    </Modal>
  );
}
