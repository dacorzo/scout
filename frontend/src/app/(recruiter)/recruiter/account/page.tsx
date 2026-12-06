"use client";

import { useCallback, useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { iniciales } from "@/lib/format";
import { api, errorMessage, fieldErrors, supabase } from "@/lib/api";
import { setYo, useReady } from "@/lib/session";
import type { MiembroDelEquipo, Papel, Yo } from "@/lib/types";
import { Btn, C, ErrorBox, Field, inputStyle, Loading, Modal, Notice } from "@/components/ui";

/** Mi cuenta con el diseño original (índice a la izquierda, secciones a la derecha): perfil (PATCH /yo), contraseña (D6) y equipo (D8). */

const CSS = `
.ac-ghost:hover { background: rgba(13,13,13,0.06) !important; }
.ac-ghost:focus-visible, .ac-btn:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
.ac-btn { transition: background 150ms, opacity 150ms; }
.ac-btn:disabled { opacity: 0.35; cursor: not-allowed !important; }
@media (max-width: 760px) { .ac-two { grid-template-columns: minmax(0, 1fr) !important; } .ac-side { position: static !important; } }
`;
const sectionTitle: CSSProperties = { margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: "#3f7a1c" };
const darkBtn: CSSProperties = { height: 44, padding: "0 20px", border: 0, borderRadius: 15, background: "#0d0d0d", color: "#f5f5f0", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer" };

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} style={{ paddingTop: 28, borderTop: `1px solid ${C.border}`, scrollMarginTop: 24 }}>
      <h2 id={`${id}-t`} style={sectionTitle}>{title}</h2>
      {intro && <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.5, color: C.muted }}>{intro}</p>}
      <div style={{ marginTop: 20 }}>{children}</div>
    </section>
  );
}

export default function AccountPage() {
  const s = useReady();
  if (!s) return null;
  const secciones = [
    { id: "perfil", label: "Perfil" },
    ...(s.user.provider === "email" ? [{ id: "contrasena", label: "Contraseña" }] : []),
    { id: "equipo", label: "Equipo" },
  ];
  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, padding: "40px 40px 64px", boxSizing: "border-box", minWidth: 0 }}>
      <style>{CSS}</style>
      <div className="ac-two" style={{ display: "grid", gridTemplateColumns: "220px minmax(0, 720px)", gap: 56, alignItems: "start" }}>
        <aside className="ac-side" style={{ position: "sticky", top: 24 }}>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>Mi cuenta</h1>
          <nav aria-label="Secciones" style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 2 }}>
            {secciones.map((x) => (
              <a key={x.id} href={`#${x.id}`} className="ac-ghost" style={{ padding: "8px 10px", margin: "0 -10px", borderRadius: 8, fontSize: 14, color: "#4d4d4d", textDecoration: "none" }}>
                {x.label}
              </a>
            ))}
          </nav>
        </aside>
        <div style={{ display: "flex", flexDirection: "column", gap: 40, minWidth: 0 }}>
          <Perfil yo={s.yo} email={s.user.email} />
          {s.user.provider === "email" && <Contrasena email={s.user.email} />}
          <Equipo yo={s.yo} dominio={s.empresa.dominio_correo} empresa={s.empresa.nombre} />
        </div>
      </div>
    </div>
  );
}

function Perfil({ yo, email }: { yo: Yo; email: string }) {
  const [nombre, setNombre] = useState(yo.nombre_completo);
  const [puesto, setPuesto] = useState(yo.puesto ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const changed = nombre.trim() !== yo.nombre_completo || (puesto.trim() || null) !== yo.puesto;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setCampos({});
    try {
      const nuevo = await api<Yo>("/reclutador/yo", { method: "PATCH", body: { nombre_completo: nombre.trim(), puesto: puesto.trim() || null } });
      setYo(nuevo);
      setMsg({ tone: "ok", text: "Guardado." });
    } catch (err) {
      setCampos(fieldErrors(err));
      setMsg({ tone: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="perfil" title="Perfil" intro="Así te ven tus compañeros de equipo y los estudiantes con los que hablas.">
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span aria-hidden style={{ width: 64, height: 64, borderRadius: "50%", background: C.lime, color: C.forest, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>
            {iniciales(nombre)}
          </span>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: C.muted }}>Tu avatar usa tus iniciales.</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
          <Field label="Nombre completo" htmlFor="ac-nombre" error={campos.nombre_completo}>
            <input id="ac-nombre" className="ui-in" value={nombre} onChange={(e) => setNombre(e.target.value)} style={inputStyle} autoComplete="name" />
          </Field>
          <Field label="Puesto" htmlFor="ac-puesto" error={campos.puesto}>
            <input id="ac-puesto" className="ui-in" value={puesto} onChange={(e) => setPuesto(e.target.value)} placeholder="Ej. Líder de Talento" style={inputStyle} autoComplete="organization-title" />
          </Field>
        </div>
        <Field label="Correo" htmlFor="ac-correo" hint="Tu correo está ligado a la verificación de tu empresa; no se puede cambiar aquí.">
          <input id="ac-correo" value={email} readOnly style={{ ...inputStyle, background: "#f0f0eb", color: C.muted }} />
        </Field>
        {msg?.tone === "error" && <Notice tone="error">{msg.text}</Notice>}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button type="submit" className="ac-btn" disabled={busy || !changed || !nombre.trim()} style={darkBtn}>
            {busy ? "Guardando…" : "Guardar cambios"}
          </button>
          {msg?.tone === "ok" && <span role="status" style={{ fontSize: 13, fontWeight: 600, color: "#3f7a1c" }}>Cambios guardados</span>}
        </div>
      </form>
    </Section>
  );
}

/** D6: primero se comprueba la contraseña actual (entrando con ella) y sólo entonces se cambia. */
function Contrasena({ email }: { email: string }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [otra, setOtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (nueva.length < 8) return setMsg({ tone: "error", text: "La contraseña nueva necesita al menos 8 caracteres." });
    if (nueva !== otra) return setMsg({ tone: "error", text: "La contraseña nueva y su confirmación no coinciden." });
    setBusy(true);
    try {
      const check = await supabase().auth.signInWithPassword({ email, password: actual });
      if (check.error) {
        setMsg({ tone: "error", text: "La contraseña actual no es correcta." });
        return;
      }
      const { error } = await supabase().auth.updateUser({ password: nueva });
      if (error) {
        const m = error.message.toLowerCase();
        setMsg({
          tone: "error",
          text: m.includes("different") || m.includes("same") ? "La contraseña nueva tiene que ser distinta de la actual." : "No pudimos cambiar tu contraseña. Inténtalo de nuevo.",
        });
        return;
      }
      setActual("");
      setNueva("");
      setOtra("");
      setMsg({ tone: "ok", text: "Contraseña actualizada." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="contrasena" title="Contraseña">
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 420 }}>
        <Field label="Contraseña actual" htmlFor="pw-actual">
          <input id="pw-actual" type="password" className="ui-in" value={actual} onChange={(e) => setActual(e.target.value)} style={inputStyle} autoComplete="current-password" />
        </Field>
        <Field label="Contraseña nueva" htmlFor="pw-nueva" hint="Mínimo 8 caracteres.">
          <input id="pw-nueva" type="password" className="ui-in" value={nueva} onChange={(e) => setNueva(e.target.value)} style={inputStyle} autoComplete="new-password" />
        </Field>
        <Field label="Confirma la contraseña nueva" htmlFor="pw-otra">
          <input id="pw-otra" type="password" className="ui-in" value={otra} onChange={(e) => setOtra(e.target.value)} style={inputStyle} autoComplete="new-password" />
        </Field>
        {msg?.tone === "error" && <Notice tone="error">{msg.text}</Notice>}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button type="submit" className="ac-btn" disabled={busy || !actual || !nueva || !otra} style={darkBtn}>
            {busy ? "Revisando…" : "Actualizar contraseña"}
          </button>
          {msg?.tone === "ok" && <span role="status" style={{ fontSize: 13, fontWeight: 600, color: "#3f7a1c" }}>{msg.text}</span>}
        </div>
      </form>
    </Section>
  );
}

/** D8: el equipo de GET /equipo; papel y quitar sólo para el administrador; sin invitaciones. */
function Equipo({ yo, dominio, empresa }: { yo: Yo; dominio: string | null; empresa: string }) {
  const [team, setTeam] = useState<MiembroDelEquipo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [quitar, setQuitar] = useState<MiembroDelEquipo | null>(null);
  const admin = yo.papel === "administrador";

  const load = useCallback(() => {
    setError(null);
    api<MiembroDelEquipo[]>("/reclutador/equipo").then(setTeam).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const papel = async (m: MiembroDelEquipo, p: Papel) => {
    setMsg(null);
    try {
      setTeam(await api<MiembroDelEquipo[]>(`/reclutador/equipo/${m.usuario_id}`, { method: "PATCH", body: { papel: p } }));
    } catch (e) {
      setMsg(errorMessage(e));
    }
  };

  const remove = async () => {
    if (!quitar) return;
    setMsg(null);
    try {
      await api(`/reclutador/equipo/${quitar.usuario_id}`, { method: "DELETE" });
      setQuitar(null);
      load();
    } catch (e) {
      setQuitar(null);
      setMsg(errorMessage(e));
    }
  };

  return (
    <Section id="equipo" title="Equipo" intro={<>Las personas de {empresa} que pueden ver candidatos y publicar vacantes. Los administradores además pueden cambiar papeles y quitar personas.</>}>
      {error && <ErrorBox message={error} onRetry={load} />}
      {!team && !error && <Loading />}
      {msg && <div style={{ marginBottom: 12 }}><Notice tone="error">{msg}</Notice></div>}
      {team && (
        <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {team.map((m) => (
            <li key={m.usuario_id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0", borderBottom: `1px solid ${C.border}`, flexWrap: "wrap" }}>
              <span aria-hidden style={{ width: 36, height: 36, flex: "none", borderRadius: "50%", background: C.forest, color: C.lime, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800 }}>
                {iniciales(m.nombre_completo)}
              </span>
              <div style={{ flex: "1 1 180px", minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {m.nombre_completo}
                  {m.soy_yo && <span style={{ fontWeight: 400, color: C.muted }}> · tú</span>}
                </p>
                <p style={{ margin: "2px 0 0", fontSize: 13, color: C.muted }}>{m.puesto ?? "Sin puesto"}</p>
              </div>
              {admin ? (
                <>
                  <label className="su-sr" htmlFor={`papel-${m.usuario_id}`} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
                    Papel de {m.nombre_completo}
                  </label>
                  <select id={`papel-${m.usuario_id}`} className="ui-in" value={m.papel} onChange={(e) => papel(m, e.target.value as Papel)} style={{ ...inputStyle, width: 150, height: 38 }}>
                    <option value="administrador">Administrador</option>
                    <option value="miembro">Miembro</option>
                  </select>
                  {!m.soy_yo && (
                    <button type="button" className="ac-ghost" onClick={() => setQuitar(m)} aria-label={`Quitar a ${m.nombre_completo}`} style={{ height: 38, padding: "0 12px", border: 0, borderRadius: 8, background: "transparent", fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: C.muted, cursor: "pointer" }}>
                      Quitar
                    </button>
                  )}
                </>
              ) : (
                <span style={{ fontSize: 13, color: C.muted, width: 150, textAlign: "right" }}>{m.papel === "administrador" ? "Administrador" : "Miembro"}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div style={{ marginTop: 16 }}>
        <Notice title="¿Cómo se suma alguien a tu equipo?">
          {dominio ? (
            <>
              Que cree su cuenta en Scout con un correo <strong>@{dominio}</strong>: entra a {empresa} como miembro, sin invitación.
            </>
          ) : (
            <>Tu empresa no tiene un dominio de correo propio en Scout, así que nadie más puede unirse por ahora. Escríbenos si necesitas sumar a alguien.</>
          )}
          {!admin && <> Sólo un administrador puede cambiar papeles o quitar a alguien.</>}
        </Notice>
      </div>
      {quitar && (
        <Modal
          title={`¿Quitar a ${quitar.nombre_completo}?`}
          warning
          onClose={() => setQuitar(null)}
          footer={
            <>
              <Btn onClick={() => setQuitar(null)}>Cancelar</Btn>
              <Btn kind="danger" onClick={remove}>Quitar del equipo</Btn>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Ya no verá las vacantes ni los candidatos de {empresa}. Siempre queda al menos un administrador.</p>
        </Modal>
      )}
    </Section>
  );
}
