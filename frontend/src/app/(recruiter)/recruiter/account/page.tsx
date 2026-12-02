"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { DEFAULT_ACCOUNT, initialsOf, loadAccount, saveAccount, type Account, type NotifPrefs, type TeamRole } from "@/lib/account";
import { EMAIL_RE } from "@/lib/email-domains";

const CSS = `
.ac-in { width: 100%; box-sizing: border-box; height: 44px; padding: 0 12px; border: 1px solid #e8e8e3; border-radius: 6px; background: #ffffff; font-family: inherit; font-size: 15px; color: #0d0d0d; outline: none; transition: border-color 150ms; }
.ac-in:focus { border-color: #0d0d0d; }
.ac-in::placeholder { color: #a3a39d; }
.ac-in[aria-invalid="true"] { border-color: #c0392b; }
.ac-in:disabled { background: #f0f0eb; color: #6b6b6b; cursor: not-allowed; }
select.ac-in { appearance: none; -webkit-appearance: none; padding-right: 32px; cursor: pointer; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236b6b6b' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 12px center; }
.ac-btn { transition: background 150ms, opacity 150ms; }
.ac-btn:disabled { opacity: 0.35; cursor: not-allowed !important; }
.ac-btn:focus-visible, .ac-ghost:focus-visible, .ac-switch:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
.ac-ghost:hover { background: rgba(13,13,13,0.06) !important; }
.ac-switch { transition: background 150ms; }
.ac-switch > span { transition: transform 200ms cubic-bezier(.16,1,.3,1); }
@keyframes acFade { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
.ac-status { animation: acFade .25s ease both; }
@media (prefers-reduced-motion: reduce) { .ac-status { animation: none; } .ac-switch > span { transition: none; } }
@media (max-width: 760px) { .ac-two { grid-template-columns: minmax(0, 1fr) !important; } .ac-side { position: static !important; } }
`;

const sectionTitle: CSSProperties = { margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: "#3f7a1c" };
const label: CSSProperties = { display: "block", marginBottom: 6, fontSize: 13, fontWeight: 600, color: "#4d4d4d" };
const help: CSSProperties = { margin: "6px 0 0", fontSize: 12, lineHeight: 1.45, color: "#6b6b6b" };
const errorText: CSSProperties = { margin: "6px 0 0", fontSize: 12, color: "#c0392b" };
const darkBtn: CSSProperties = { height: 44, padding: "0 20px", border: 0, borderRadius: 15, background: "#0d0d0d", color: "#f5f5f0", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer" };

const SECTIONS = [
  { id: "perfil", label: "Perfil" },
  { id: "contrasena", label: "Contraseña" },
  { id: "notificaciones", label: "Notificaciones" },
  { id: "equipo", label: "Equipo" },
];

const NOTIF_OPTIONS: { key: keyof NotifPrefs; title: string; detail: string }[] = [
  { key: "newApplications", title: "Nuevas aplicaciones", detail: "Cuando un estudiante aplica a una de tus vacantes." },
  { key: "superLikes", title: "Super likes", detail: "Cuando alguien con match alto muestra interés especial." },
  { key: "closingSoon", title: "Vacantes por cerrar", detail: "Cuatro días antes de la fecha límite, si hay aplicaciones sin revisar." },
  { key: "weeklyDigest", title: "Resumen semanal por correo", detail: "Cada lunes: visitas, interesados y entrevistas de la semana." },
];

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} style={{ paddingTop: 28, borderTop: "1px solid #e8e8e3", scrollMarginTop: 24 }}>
      <h2 id={`${id}-t`} style={sectionTitle}>{title}</h2>
      {intro && <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.5, color: "#6b6b6b" }}>{intro}</p>}
      <div style={{ marginTop: 20 }}>{children}</div>
    </section>
  );
}

function Status({ children }: { children: ReactNode }) {
  return (
    <span role="status" className="ac-status" style={{ fontSize: 13, fontWeight: 600, color: "#3f7a1c" }}>
      {children}
    </span>
  );
}

function Switch({ on, onChange, labelledBy }: { on: boolean; onChange: () => void; labelledBy: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      className="ac-switch"
      onClick={onChange}
      style={{ flex: "none", width: 44, height: 26, padding: 3, border: 0, borderRadius: 13, background: on ? "#103713" : "#d4d4cd", cursor: "pointer", display: "flex" }}
    >
      <span aria-hidden style={{ width: 20, height: 20, borderRadius: "50%", background: on ? "#abeb68" : "#ffffff", transform: on ? "translateX(18px)" : "none" }} />
    </button>
  );
}

/** Shows a status message for a few seconds. */
function useFlash(): [string | null, (msg: string) => void] {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [
    msg,
    (m: string) => {
      setMsg(m);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setMsg(null), 3000);
    },
  ];
}

export default function AccountPage() {
  const [account, setAccount] = useState<Account>(DEFAULT_ACCOUNT);
  const [profile, setProfile] = useState({ name: DEFAULT_ACCOUNT.name, role: DEFAULT_ACCOUNT.role });
  const [profileMsg, flashProfile] = useFlash();
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwTried, setPwTried] = useState(false);
  const [pwMsg, flashPw] = useFlash();
  const [notifMsg, flashNotif] = useFlash();
  const [invite, setInvite] = useState({ email: "", role: "reclutador" as TeamRole });
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [teamMsg, flashTeam] = useFlash();

  // Restore saved settings after mount (avoids a hydration mismatch)
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const saved = loadAccount();
    if (saved) {
      setAccount(saved);
      setProfile({ name: saved.name, role: saved.role });
    }
    setLoaded(true);
  }, []);

  const persist = (next: Account) => {
    setAccount(next);
    saveAccount(next);
    // Lets the header avatar pick up a new name without a reload
    window.dispatchEvent(new Event("scout:account"));
  };

  // ── Perfil
  const profileDirty = profile.name.trim() !== account.name || profile.role.trim() !== account.role;
  const nameError = !profile.name.trim() ? "Escribe tu nombre." : null;
  const saveProfile = (e: FormEvent) => {
    e.preventDefault();
    if (!profileDirty || nameError) return;
    persist({ ...account, name: profile.name.trim(), role: profile.role.trim() });
    flashProfile("Cambios guardados");
  };

  // ── Contraseña (mock: validated here, Supabase Auth checks the current one)
  const pwErrors = {
    current: !pw.current ? "Escribe tu contraseña actual." : null,
    next: pw.next.length < 8 ? "Usa al menos 8 caracteres." : pw.next === pw.current ? "Debe ser distinta a la actual." : null,
    confirm: pw.confirm !== pw.next ? "Las contraseñas no coinciden." : null,
  };
  const pwValid = !pwErrors.current && !pwErrors.next && !pwErrors.confirm;
  const savePw = (e: FormEvent) => {
    e.preventDefault();
    setPwTried(true);
    if (!pwValid) return;
    setPw({ current: "", next: "", confirm: "" });
    setPwTried(false);
    flashPw("Contraseña actualizada");
  };

  // ── Notificaciones (se guardan al cambiar)
  const toggleNotif = (k: keyof NotifPrefs) => {
    persist({ ...account, notifs: { ...account.notifs, [k]: !account.notifs[k] } });
    flashNotif("Preferencias guardadas");
  };

  // ── Equipo
  const me = account.email.toLowerCase();
  const sendInvite = (e: FormEvent) => {
    e.preventDefault();
    const email = invite.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return setInviteError("Revisa el correo, parece incompleto.");
    if (account.team.some((m) => m.email.toLowerCase() === email)) return setInviteError("Esa persona ya está en tu equipo.");
    setInviteError(null);
    persist({ ...account, team: [...account.team, { email, role: invite.role, pending: true }] });
    setInvite({ email: "", role: invite.role });
    flashTeam(`Invitación enviada a ${email}`);
  };
  const setRole = (email: string, role: TeamRole) => persist({ ...account, team: account.team.map((m) => (m.email === email ? { ...m, role } : m)) });
  const remove = (email: string) => {
    persist({ ...account, team: account.team.filter((m) => m.email !== email) });
    flashTeam("Se quitó del equipo");
  };

  // Until this account's settings are loaded, a blank sheet (never a flash of the demo recruiter)
  if (!loaded) return <div className="page-sheet m-pad" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)" }} />;

  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", padding: "40px 40px 64px", boxSizing: "border-box" }}>
      <style>{CSS}</style>

      <div className="ac-two" style={{ display: "grid", gridTemplateColumns: "220px minmax(0, 720px)", gap: 56, alignItems: "start" }}>
        {/* Section index */}
        <aside className="ac-side" style={{ position: "sticky", top: 24 }}>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>Mi cuenta</h1>
          <nav aria-label="Secciones" style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 2 }}>
            {SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="ac-ghost" style={{ padding: "8px 10px", margin: "0 -10px", borderRadius: 8, fontSize: 14, color: "#4d4d4d", textDecoration: "none" }}>
                {s.label}
              </a>
            ))}
          </nav>
        </aside>

        <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
          {/* Perfil */}
          <Section id="perfil" title="Perfil" intro="Así te ven tus compañeros de equipo y los estudiantes con los que hablas.">
            <form onSubmit={saveProfile} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <span aria-hidden style={{ width: 64, height: 64, borderRadius: "50%", background: "#abeb68", color: "#103713", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>
                  {initialsOf(profile.name)}
                </span>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "#6b6b6b" }}>Tu avatar usa tus iniciales.<br />Pronto podrás subir una foto.</p>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
                <div>
                  <label htmlFor="ac-name" style={label}>Nombre</label>
                  <input id="ac-name" className="ac-in" autoComplete="name" value={profile.name} aria-invalid={!!nameError} aria-describedby={nameError ? "ac-name-err" : undefined} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} />
                  {nameError && <p id="ac-name-err" style={errorText}>{nameError}</p>}
                </div>
                <div>
                  <label htmlFor="ac-role" style={label}>Puesto</label>
                  <input id="ac-role" className="ac-in" autoComplete="organization-title" placeholder="Ej. Líder de Talento" value={profile.role} onChange={(e) => setProfile((p) => ({ ...p, role: e.target.value }))} />
                </div>
              </div>
              <div>
                <label htmlFor="ac-email" style={label}>Correo</label>
                <input id="ac-email" className="ac-in" value={account.email} disabled aria-describedby="ac-email-help" />
                <p id="ac-email-help" style={help}>Tu correo está ligado a la verificación de tu empresa. Para cambiarlo, escríbenos a soporte.</p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <button type="submit" className="ac-btn" disabled={!profileDirty || !!nameError} style={darkBtn}>Guardar cambios</button>
                {profileMsg && <Status>{profileMsg}</Status>}
              </div>
            </form>
          </Section>

          {/* Contraseña */}
          <Section id="contrasena" title="Contraseña">
            <form onSubmit={savePw} noValidate style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 420 }}>
              {([
                { k: "current", label: "Contraseña actual", auto: "current-password" },
                { k: "next", label: "Nueva contraseña", auto: "new-password", hint: "Mínimo 8 caracteres." },
                { k: "confirm", label: "Confirma la nueva contraseña", auto: "new-password" },
              ] as const).map((f) => {
                const err = pwTried ? pwErrors[f.k] : null;
                return (
                  <div key={f.k}>
                    <label htmlFor={`ac-pw-${f.k}`} style={label}>{f.label}</label>
                    <input id={`ac-pw-${f.k}`} type="password" className="ac-in" autoComplete={f.auto} value={pw[f.k]} aria-invalid={!!err} aria-describedby={err ? `ac-pw-${f.k}-err` : undefined} onChange={(e) => setPw((p) => ({ ...p, [f.k]: e.target.value }))} />
                    {err ? <p id={`ac-pw-${f.k}-err`} style={errorText}>{err}</p> : "hint" in f ? <p style={help}>{f.hint}</p> : null}
                  </div>
                );
              })}
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <button type="submit" className="ac-btn" disabled={!pw.current && !pw.next && !pw.confirm} style={darkBtn}>Actualizar contraseña</button>
                {pwMsg && <Status>{pwMsg}</Status>}
              </div>
            </form>
          </Section>

          {/* Notificaciones */}
          <Section id="notificaciones" title="Notificaciones" intro="Elige qué te avisamos. Los cambios se guardan solos.">
            <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {NOTIF_OPTIONS.map((o) => (
                <li key={o.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, padding: "14px 0", borderBottom: "1px solid #e8e8e3" }}>
                  <span>
                    <span id={`ac-n-${o.key}`} style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{o.title}</span>
                    <span style={{ display: "block", marginTop: 2, fontSize: 13, color: "#6b6b6b" }}>{o.detail}</span>
                  </span>
                  <Switch on={account.notifs[o.key]} onChange={() => toggleNotif(o.key)} labelledBy={`ac-n-${o.key}`} />
                </li>
              ))}
            </ul>
            <div style={{ minHeight: 24, marginTop: 10 }}>{notifMsg && <Status>{notifMsg}</Status>}</div>
          </Section>

          {/* Equipo */}
          <Section id="equipo" title="Equipo" intro="Las personas de tu empresa que pueden ver candidatos y publicar vacantes. Los administradores además pueden invitar y quitar personas.">
            <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {account.team.map((m) => {
                const isMe = m.email.toLowerCase() === me;
                return (
                  <li key={m.email} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0", borderBottom: "1px solid #e8e8e3", flexWrap: "wrap" }}>
                    <span aria-hidden style={{ width: 36, height: 36, flex: "none", borderRadius: "50%", background: m.pending ? "#e8e8e3" : "#103713", color: m.pending ? "#6b6b6b" : "#abeb68", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800 }}>
                      {m.name ? initialsOf(m.name) : m.email[0].toUpperCase()}
                    </span>
                    <span style={{ flex: "1 1 180px", minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {isMe ? account.name : m.name ?? m.email}
                        {isMe && <span style={{ fontWeight: 400, color: "#6b6b6b" }}> · tú</span>}
                      </span>
                      <span style={{ display: "block", fontSize: 13, color: "#6b6b6b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {m.pending ? "Invitación enviada · " : ""}{m.email}
                      </span>
                    </span>
                    {isMe ? (
                      <span style={{ fontSize: 13, color: "#6b6b6b", width: 150, textAlign: "right" }}>Administrador</span>
                    ) : (
                      <>
                        <label htmlFor={`ac-role-${m.email}`} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Rol de {m.name ?? m.email}</label>
                        <select id={`ac-role-${m.email}`} className="ac-in" value={m.role} onChange={(e) => setRole(m.email, e.target.value as TeamRole)} style={{ width: 150, height: 38, fontSize: 14 }}>
                          <option value="reclutador">Reclutador</option>
                          <option value="admin">Administrador</option>
                        </select>
                        <button type="button" className="ac-ghost" onClick={() => remove(m.email)} aria-label={`Quitar a ${m.name ?? m.email}`} style={{ height: 38, padding: "0 12px", border: 0, borderRadius: 8, background: "transparent", fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: "#6b6b6b", cursor: "pointer" }}>
                          {m.pending ? "Cancelar" : "Quitar"}
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>

            {account.team.length === 1 && (
              <p style={{ margin: "14px 0 0", fontSize: 14, lineHeight: 1.5, color: "#6b6b6b" }}>
                Por ahora eres solo tú. Invita a quien te ayude a revisar candidatos; cada persona entra con su propio correo.
              </p>
            )}
            <form onSubmit={sendInvite} noValidate style={{ marginTop: 20 }}>
              <label htmlFor="ac-invite" style={label}>Invitar a alguien</label>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <input id="ac-invite" type="email" className="ac-in" placeholder="nombre@empresa.com" value={invite.email} aria-invalid={!!inviteError} aria-describedby={inviteError ? "ac-invite-err" : undefined} onChange={(e) => { setInvite((v) => ({ ...v, email: e.target.value })); setInviteError(null); }} style={{ flex: "1 1 220px", width: "auto" }} />
                <label htmlFor="ac-invite-role" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Rol</label>
                <select id="ac-invite-role" className="ac-in" value={invite.role} onChange={(e) => setInvite((v) => ({ ...v, role: e.target.value as TeamRole }))} style={{ width: 150 }}>
                  <option value="reclutador">Reclutador</option>
                  <option value="admin">Administrador</option>
                </select>
                <button type="submit" className="ac-btn" disabled={!invite.email.trim()} style={darkBtn}>Enviar invitación</button>
              </div>
              {inviteError && <p id="ac-invite-err" style={errorText}>{inviteError}</p>}
              <div style={{ minHeight: 24, marginTop: 10 }}>{teamMsg && <Status>{teamMsg}</Status>}</div>
            </form>
          </Section>
        </div>
      </div>
    </div>
  );
}
