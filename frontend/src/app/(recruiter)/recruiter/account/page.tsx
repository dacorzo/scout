"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, errorMessage, fieldErrors, supabase } from "@/lib/api";
import { setYo, useReady } from "@/lib/session";
import type { MiembroDelEquipo, Papel, Yo } from "@/lib/types";
import { Badge, Btn, C, Card, ErrorBox, Field, H2, inputStyle, Loading, Modal, Notice, Page } from "@/components/ui";

/** Mi cuenta: perfil (PATCH /yo), contraseña (D6) y equipo (D8). */
export default function AccountPage() {
  const s = useReady();
  if (!s) return null;
  return (
    <Page eyebrow="Mi cuenta" title={s.yo.nombre_completo}>
      <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <Perfil yo={s.yo} email={s.user.email} />
          {s.user.provider === "email" && <Contrasena email={s.user.email} />}
        </div>
        <Equipo yo={s.yo} dominio={s.empresa.dominio_correo} empresa={s.empresa.nombre} />
      </div>
    </Page>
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
    <Card>
      <H2>Tu perfil</H2>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="Nombre completo" htmlFor="ac-nombre" error={campos.nombre_completo}>
          <input id="ac-nombre" className="ui-in" value={nombre} onChange={(e) => setNombre(e.target.value)} style={inputStyle} autoComplete="name" />
        </Field>
        <Field label="Puesto" htmlFor="ac-puesto" error={campos.puesto}>
          <input id="ac-puesto" className="ui-in" value={puesto} onChange={(e) => setPuesto(e.target.value)} style={inputStyle} autoComplete="organization-title" />
        </Field>
        <Field label="Correo" htmlFor="ac-correo" hint="Es con el que entras a Scout; no se puede cambiar aquí.">
          <input id="ac-correo" value={email} readOnly style={{ ...inputStyle, background: "#f1f1ec", color: C.muted }} />
        </Field>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div>
          <Btn kind="primary" type="submit" disabled={busy || !changed || !nombre.trim()}>
            {busy ? "Guardando…" : "Guardar cambios"}
          </Btn>
        </div>
      </form>
    </Card>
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
    <Card>
      <H2>Contraseña</H2>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="Contraseña actual" htmlFor="pw-actual">
          <input id="pw-actual" type="password" className="ui-in" value={actual} onChange={(e) => setActual(e.target.value)} style={inputStyle} autoComplete="current-password" />
        </Field>
        <Field label="Contraseña nueva" htmlFor="pw-nueva" hint="Mínimo 8 caracteres.">
          <input id="pw-nueva" type="password" className="ui-in" value={nueva} onChange={(e) => setNueva(e.target.value)} style={inputStyle} autoComplete="new-password" />
        </Field>
        <Field label="Confirma la contraseña nueva" htmlFor="pw-otra">
          <input id="pw-otra" type="password" className="ui-in" value={otra} onChange={(e) => setOtra(e.target.value)} style={inputStyle} autoComplete="new-password" />
        </Field>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div>
          <Btn kind="primary" type="submit" disabled={busy || !actual || !nueva || !otra}>
            {busy ? "Revisando…" : "Cambiar contraseña"}
          </Btn>
        </div>
      </form>
    </Card>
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
    <Card>
      <H2>Equipo de {empresa}</H2>
      {error && <ErrorBox message={error} onRetry={load} />}
      {!team && !error && <Loading />}
      {msg && <div style={{ marginBottom: 12 }}><Notice tone="error">{msg}</Notice></div>}
      {team && (
        <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {team.map((m) => (
            <li key={m.usuario_id} className="m-wrap" style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: `1px solid ${C.border}` }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                  {m.nombre_completo} {m.soy_yo && <span style={{ fontWeight: 400, color: C.muted }}>(tú)</span>}
                </p>
                <p style={{ margin: "2px 0 0", fontSize: 13, color: C.muted }}>{m.puesto ?? "Sin puesto"}</p>
              </div>
              {admin ? (
                <>
                  <label className="su-sr" htmlFor={`papel-${m.usuario_id}`} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
                    Papel de {m.nombre_completo}
                  </label>
                  <select id={`papel-${m.usuario_id}`} className="ui-in" value={m.papel} onChange={(e) => papel(m, e.target.value as Papel)} style={{ ...inputStyle, width: "auto", height: 36 }}>
                    <option value="administrador">Administrador</option>
                    <option value="miembro">Miembro</option>
                  </select>
                  {!m.soy_yo && (
                    <Btn small kind="danger" onClick={() => setQuitar(m)}>
                      Quitar
                    </Btn>
                  )}
                </>
              ) : (
                <Badge tone={m.papel === "administrador" ? "dark" : "neutral"}>{m.papel === "administrador" ? "Administrador" : "Miembro"}</Badge>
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
    </Card>
  );
}
