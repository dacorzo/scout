"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ScoutMark } from "@/components/scout-mark";
import { supabase } from "@/lib/api";
import { loadSession } from "@/lib/session";

/**
 * Escribir la contraseña nueva (D7). Se llega desde el enlace de «¿Olvidaste tu contraseña?»:
 * Supabase abre la sesión de recuperación al cargar la página y aquí sólo se cambia la contraseña.
 */
export default function RestablecerPage() {
  const router = useRouter();
  const [estado, setEstado] = useState<"revisando" | "listo" | "sin_enlace" | "hecho">("revisando");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const { data: sub } = supabase().auth.onAuthStateChange((event, session) => {
      if (alive && session && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN")) setEstado("listo");
    });
    // Enlace con los datos en «#» (flujo implícito): se abre la sesión con ellos
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    if (access_token && refresh_token) {
      supabase()
        .auth.setSession({ access_token, refresh_token })
        .then(({ data }) => {
          if (alive && data.session) setEstado("listo");
          window.history.replaceState(null, "", "/restablecer");
        });
    }
    // Da tiempo a que Supabase canjee el código del enlace (?code=)
    const t = window.setTimeout(async () => {
      const { data } = await supabase().auth.getSession();
      if (alive) setEstado((e) => (e === "revisando" ? (data.session ? "listo" : "sin_enlace") : e));
    }, 2500);
    return () => {
      alive = false;
      window.clearTimeout(t);
      sub.subscription.unsubscribe();
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw.length < 8) return setError("Usa al menos 8 caracteres.");
    if (pw !== pw2) return setError("Las dos contraseñas no coinciden.");
    setBusy(true);
    const { error: err } = await supabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (err) {
      const m = err.message.toLowerCase();
      setError(
        m.includes("different") || m.includes("same")
          ? "La contraseña nueva tiene que ser distinta de la anterior."
          : m.includes("weak") || m.includes("password")
            ? "Elige una contraseña más segura (mínimo 8 caracteres, combina letras y números)."
            : "No pudimos cambiar tu contraseña. Pide otro enlace e inténtalo de nuevo.",
      );
      return;
    }
    setEstado("hecho");
  };

  const ir = async () => {
    const s = await loadSession();
    router.replace(s.status === "ready" ? "/recruiter/dashboard" : s.status === "incomplete" || s.status === "culture" ? "/signup" : "/");
  };

  const input = { boxSizing: "border-box" as const, width: "100%", height: 48, padding: "0 14px", borderRadius: 12, border: "1.5px solid #3f6b43", background: "#0b2a0e", color: "#f5f5f0", fontSize: 15, outline: "none" };
  return (
    <div style={{ minHeight: "100vh", background: "#0F2410", color: "#f5f5f0", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 420, display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ScoutMark />
          <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em", color: "#abeb68" }}>scout</span>
        </div>
        {estado === "revisando" && <p role="status">Revisando tu enlace…</p>}
        {estado === "sin_enlace" && (
          <>
            <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em" }}>Este enlace ya no sirve</h1>
            <p style={{ margin: 0, color: "rgba(245,245,240,0.75)", lineHeight: 1.5 }}>Los enlaces para cambiar la contraseña se usan una sola vez, caducan y hay que abrirlos en el mismo navegador donde se pidieron. Pide otro en «¿Olvidaste tu contraseña?».</p>
            <Link href="/" style={{ color: "#abeb68", fontWeight: 700 }}>Ir a iniciar sesión</Link>
          </>
        )}
        {estado === "listo" && (
          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em" }}>Escribe tu contraseña nueva</h1>
            <label htmlFor="rp-1" style={{ fontSize: 13, color: "rgba(245,245,240,0.75)" }}>Contraseña nueva</label>
            <input id="rp-1" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} style={input} />
            <label htmlFor="rp-2" style={{ fontSize: 13, color: "rgba(245,245,240,0.75)" }}>Repítela</label>
            <input id="rp-2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} style={input} />
            {error && <p role="alert" style={{ margin: 0, color: "#ffb4a3", fontSize: 13 }}>{error}</p>}
            <button type="submit" disabled={busy} style={{ height: 52, border: 0, borderRadius: 14, background: "#abeb68", color: "#0d0d0d", fontWeight: 700, fontSize: 16 }}>
              {busy ? "Guardando…" : "Guardar contraseña"}
            </button>
          </form>
        )}
        {estado === "hecho" && (
          <>
            <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em" }}>Contraseña actualizada</h1>
            <p style={{ margin: 0, color: "rgba(245,245,240,0.75)" }}>Ya puedes entrar con tu contraseña nueva.</p>
            <button type="button" onClick={ir} style={{ height: 52, border: 0, borderRadius: 14, background: "#abeb68", color: "#0d0d0d", fontWeight: 700, fontSize: 16 }}>
              Continuar
            </button>
          </>
        )}
      </div>
    </div>
  );
}
