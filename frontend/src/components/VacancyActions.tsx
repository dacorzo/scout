"use client";

import { useEffect, useState } from "react";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import type { EstadoPostulacion, EstadoVacante, VacanteEnLista } from "@/lib/types";
import { Btn, BtnLink, C, Field, Modal, Notice } from "@/components/ui";
import { G2 } from "@/components/Tablero";

/**
 * Pausar, reanudar, cerrar, duplicar, editar y borrar (sólo borradores), según el estado que dice el backend.
 * Cada botón llama a su llamada; si el backend no lo permite, se muestra su mensaje.
 */
export function VacancyActions({
  v,
  onDone,
  onError,
  onBorrar,
  small = true,
  sinEditar,
}: {
  v: { id: number; estado: EstadoVacante; titulo: string };
  onDone: (texto: string, nueva?: VacanteEnLista) => void;
  onError: (texto: string) => void;
  onBorrar?: () => void;
  small?: boolean;
  sinEditar?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [cerrar, setCerrar] = useState(false);

  const post = async (accion: "pausar" | "reanudar" | "duplicar", texto: string) => {
    setBusy(true);
    try {
      const r = await api<VacanteEnLista>(`/reclutador/vacantes/${v.id}/${accion}`, { method: "POST" });
      onDone(texto, accion === "duplicar" ? r : undefined);
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {(v.estado === "activa" || v.estado === "pausada") && !sinEditar && (
        <BtnLink small={small} href={`/recruiter/vacancies/${v.id}/edit`}>Editar</BtnLink>
      )}
      {v.estado === "activa" && <Btn small={small} disabled={busy} onClick={() => post("pausar", "Vacante pausada: ya no sale en Descubrir.")}>Pausar</Btn>}
      {v.estado === "pausada" && <Btn small={small} disabled={busy} onClick={() => post("reanudar", "Vacante reanudada: vuelve a salir en Descubrir.")}>Reanudar</Btn>}
      {(v.estado === "activa" || v.estado === "pausada") && <Btn small={small} disabled={busy} onClick={() => setCerrar(true)}>Cerrar</Btn>}
      <Btn small={small} disabled={busy} onClick={() => post("duplicar", "Vacante duplicada como borrador.")}>Duplicar</Btn>
      {v.estado === "borrador" && onBorrar && <Btn small={small} kind="danger" disabled={busy} onClick={onBorrar}>Borrar</Btn>}
      {cerrar && <CerrarVacante v={v} onClose={() => setCerrar(false)} onDone={(t) => { setCerrar(false); onDone(t); }} />}
    </>
  );
}

const ORDEN: EstadoPostulacion[] = ["interesado", "invitado", "aplico", "entrevista", "oferta"];

/**
 * «¿Cerrar esta vacante?» (versión 8): dice cuántos siguen en proceso y pide el mensaje que les llega
 * (prellenado, se puede cambiar). Con alguien en Oferta no deja cerrar: primero se retira la oferta.
 */
function CerrarVacante({ v, onClose, onDone }: { v: { id: number; titulo: string }; onClose: () => void; onDone: (texto: string) => void }) {
  const [enProceso, setEnProceso] = useState<Partial<Record<EstadoPostulacion, number>> | null>(null);
  const [mensaje, setMensaje] = useState(`¡Hola! Cerramos la vacante «${v.titulo}». Gracias por tu tiempo y tu interés en nosotros; nos encantaría verte en nuestras próximas vacantes.`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campo, setCampo] = useState<string | undefined>();

  useEffect(() => {
    api<{ en_proceso: Partial<Record<EstadoPostulacion, number>> }>(`/reclutador/vacantes/${v.id}/cierre`)
      .then((r) => setEnProceso(r.en_proceso))
      .catch((e) => setError(errorMessage(e)));
  }, [v.id]);

  const total = enProceso ? ORDEN.reduce((n, e) => n + (enProceso[e] ?? 0), 0) : 0;
  const conOferta = (enProceso?.oferta ?? 0) > 0;
  const avisar = total - (enProceso?.oferta ?? 0);

  const cerrar = async () => {
    setBusy(true);
    setError(null);
    setCampo(undefined);
    try {
      await api(`/reclutador/vacantes/${v.id}/cerrar`, { method: "POST", body: avisar ? { mensaje: mensaje.trim() } : {} });
      onDone(avisar ? `Vacante cerrada. Les avisamos a ${avisar === 1 ? "1 candidato" : `${avisar} candidatos`}.` : "Vacante cerrada.");
    } catch (e) {
      const campos = fieldErrors(e);
      if (campos.mensaje) setCampo(campos.mensaje);
      else setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="¿Cerrar esta vacante?"
      warning
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancelar</Btn>
          <Btn kind="danger" disabled={busy || !enProceso || conOferta || (avisar > 0 && !mensaje.trim())} onClick={cerrar}>
            {busy ? "Cerrando…" : avisar ? `Cerrar y avisar a ${avisar}` : "Cerrar vacante"}
          </Btn>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
          «{v.titulo}» deja de recibir interesados y ya no se puede volver a abrir. Si la necesitas otra vez, la puedes duplicar.
        </p>
        {!enProceso && !error && <p style={{ margin: 0, fontSize: 13, color: C.muted }}>Revisando quién sigue en proceso…</p>}
        {enProceso && total > 0 && (
          <div style={{ background: "#f0ece0", borderRadius: 12, padding: "12px 14px" }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{total === 1 ? "1 candidato sigue en proceso" : `${total} candidatos siguen en proceso`}</p>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: C.muted }}>
              {ORDEN.filter((e) => enProceso[e]).map((e) => `${enProceso[e]} en ${G2[e]}`).join(" · ")}
            </p>
          </div>
        )}
        {conOferta ? (
          <Notice tone="warn" title="Hay una oferta pendiente">
            Retira la oferta desde la ficha del candidato, o espera su respuesta, antes de cerrar la vacante.
          </Notice>
        ) : (
          avisar > 0 && (
            <Field label="Mensaje para los candidatos" htmlFor="cv-mensaje" error={campo} hint="Obligatorio. Les llega a todos como notificación y su postulación queda como «Cerrada». Sus entrevistas pendientes se cancelan.">
              <textarea id="cv-mensaje" className="ui-in" rows={4} maxLength={500} value={mensaje} onChange={(e) => setMensaje(e.target.value)} style={{ height: "auto", padding: "10px 12px", lineHeight: 1.5 }} />
            </Field>
          )
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Modal>
  );
}
