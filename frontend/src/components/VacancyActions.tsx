"use client";

import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import type { EstadoVacante, VacanteEnLista } from "@/lib/types";
import { Btn, BtnLink, Modal } from "@/components/ui";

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

  const post = async (accion: "pausar" | "reanudar" | "cerrar" | "duplicar", texto: string) => {
    setBusy(true);
    try {
      const r = await api<VacanteEnLista>(`/reclutador/vacantes/${v.id}/${accion}`, { method: "POST" });
      onDone(texto, accion === "duplicar" ? r : undefined);
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusy(false);
      setCerrar(false);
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
      {cerrar && (
        <Modal
          title="¿Cerrar esta vacante?"
          warning
          onClose={() => setCerrar(false)}
          footer={
            <>
              <Btn onClick={() => setCerrar(false)}>Cancelar</Btn>
              <Btn kind="danger" disabled={busy} onClick={() => post("cerrar", "Vacante cerrada.")}>Cerrar vacante</Btn>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
            «{v.titulo}» deja de recibir interesados y ya no se puede volver a abrir. Si la necesitas otra vez, la puedes duplicar.
          </p>
        </Modal>
      )}
    </>
  );
}
