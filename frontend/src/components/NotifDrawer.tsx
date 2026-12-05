"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { hace } from "@/lib/format";
import type { Notificacion, Page } from "@/lib/types";
import { Btn, C } from "@/components/ui";

/**
 * Notificaciones del reclutador (D19): la lista sale de GET /notificaciones; cada una lleva a su
 * pantalla por su `tipo` y sus ids; «Marcar como leída» y «Leer todas» llaman al backend.
 */

/** A qué pantalla lleva cada notificación. */
export function notifHref(n: Notificacion): string {
  if (n.tipo === "recordatorio_borrador" && n.vacante_id) return `/recruiter/vacancies/${n.vacante_id}/edit`;
  if (n.postulacion_id && n.vacante_id) return `/recruiter/vacancies/${n.vacante_id}?candidate=${n.postulacion_id}`;
  if (n.vacante_id) return `/recruiter/vacancies/${n.vacante_id}`;
  // Sin vacante: los avisos del equipo de Scout (verificación de la empresa).
  if (n.tipo === "sistema") return "/recruiter/company";
  return "/recruiter/dashboard";
}

const ICON: Record<string, string> = {
  nuevo_interes: "♥",
  super_like: "★",
  nueva_aplicacion: "✉",
  nuevos_interesados: "♥",
  oferta_aceptada: "✓",
  entrevista_hoy: "◷",
  cierra_pronto: "⏳",
  recordatorio_borrador: "✎",
  sistema: "i",
};

export default function NotifDrawer({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged: () => void }) {
  const router = useRouter();
  const [items, setItems] = useState<Notificacion[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (after?: string | null) => {
      setError(null);
      try {
        const page = await api<Page<Notificacion>>(`/notificaciones?limite=30${onlyUnread ? "&solo_no_leidas=true" : ""}${after ? `&despues=${encodeURIComponent(after)}` : ""}`);
        setItems((prev) => (after && prev ? [...prev, ...page.elementos] : page.elementos));
        setNext(page.siguiente);
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [onlyUnread],
  );

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const markRead = async (n: Notificacion) => {
    if (n.leida_en) return;
    try {
      await api(`/notificaciones/${n.id}/leida`, { method: "POST" });
      setItems((prev) => prev?.map((x) => (x.id === n.id ? { ...x, leida_en: new Date().toISOString() } : x)) ?? null);
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const readAll = async () => {
    try {
      await api("/notificaciones/leer-todas", { method: "POST" });
      await load();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const openOne = async (n: Notificacion) => {
    await markRead(n);
    onClose();
    router.push(notifHref(n));
  };

  if (!open) return null;
  return (
    <div onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ position: "fixed", inset: 0, zIndex: 150, background: "rgba(13,13,13,0.35)" }}>
      <aside role="dialog" aria-modal="true" aria-label="Notificaciones" style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: "min(420px, 100vw)", background: C.off, color: C.ink, boxShadow: "-16px 0 40px rgba(0,0,0,0.2)", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "20px 20px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em" }}>Notificaciones</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar notificaciones" style={{ width: 36, height: 36, border: 0, borderRadius: "50%", background: "#e8e8e3", fontSize: 18 }}>
            ×
          </button>
        </div>
        <div style={{ padding: "0 20px 12px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Btn small kind={onlyUnread ? "secondary" : "dark"} onClick={() => setOnlyUnread(false)}>Todas</Btn>
          <Btn small kind={onlyUnread ? "dark" : "secondary"} onClick={() => setOnlyUnread(true)}>Sin leer</Btn>
          <span style={{ flex: 1 }} />
          <Btn small kind="ghost" onClick={readAll}>Leer todas</Btn>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "0 12px 20px" }}>
          {error && <p role="alert" style={{ margin: "8px", fontSize: 13, color: C.red }}>{error}</p>}
          {items === null && !error && <p style={{ margin: 12, fontSize: 14, color: C.muted }}>Cargando…</p>}
          {items?.length === 0 && <p style={{ margin: 12, fontSize: 14, color: C.muted }}>{onlyUnread ? "No tienes notificaciones sin leer." : "Todavía no tienes notificaciones."}</p>}
          <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {items?.map((n) => (
              <li key={n.id} style={{ display: "flex", gap: 6, alignItems: "flex-start", borderRadius: 12, background: n.leida_en ? "transparent" : "#fff", marginBottom: 4 }}>
                <button type="button" onClick={() => openOne(n)} style={{ flex: 1, minWidth: 0, display: "flex", gap: 12, textAlign: "left", padding: 12, border: 0, background: "transparent", color: C.ink }}>
                  <span aria-hidden style={{ flex: "none", width: 34, height: 34, borderRadius: "50%", background: n.leida_en ? "#e8e8e3" : C.forest, color: n.leida_en ? C.muted : C.lime, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 800 }}>
                    {ICON[n.tipo] ?? "•"}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: n.leida_en ? 400 : 700 }}>{n.titulo}</span>
                    {n.cuerpo && <span style={{ display: "block", marginTop: 2, fontSize: 13, color: C.muted, overflowWrap: "anywhere" }}>{n.cuerpo}</span>}
                    <span style={{ display: "block", marginTop: 4, fontSize: 12, color: C.muted }}>{hace(n.creada_en)}</span>
                  </span>
                </button>
                {!n.leida_en && (
                  <button type="button" onClick={() => markRead(n)} title="Marcar como leída" aria-label={`Marcar como leída: ${n.titulo}`} style={{ flex: "none", margin: 10, height: 30, padding: "0 10px", border: `1px solid ${C.border}`, borderRadius: 8, background: "#fff", fontSize: 12, fontWeight: 600 }}>
                    Leída
                  </button>
                )}
              </li>
            ))}
          </ul>
          {next && (
            <div style={{ textAlign: "center", marginTop: 8 }}>
              <Btn small onClick={() => load(next)}>Ver más</Btn>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
