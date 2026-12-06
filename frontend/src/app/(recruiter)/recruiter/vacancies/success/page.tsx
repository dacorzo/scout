"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { fecha } from "@/lib/format";
import type { Vacante } from "@/lib/types";
import { ErrorBox, Page } from "@/components/ui";

/**
 * «Listo» con el diseño original (insignia, confeti y tres datos). D20: sólo con el id de la vacante recién
 * publicada; muestra sus datos reales, sin números inventados.
 */

const CSS = `
@keyframes pgIn { from { opacity: 0; transform: translateY(28px) } to { opacity: 1; transform: translateY(0) } }
@keyframes psPop { from { opacity: 0; transform: scale(.86) } to { opacity: 1; transform: scale(1) } }
@keyframes psRise { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: translateY(0) } }
@keyframes cfX { from { transform: translateX(0) } to { transform: translateX(var(--dx)) } }
@keyframes cfY {
  0%   { opacity: 1; transform: translateY(0) rotate(0) scale(.5);
         animation-timing-function: cubic-bezier(.15,.85,.35,1) }
  25%  { opacity: 1; transform: translateY(var(--dy)) rotate(calc(var(--r) * .3)) scale(1);
         animation-timing-function: cubic-bezier(.45,0,.85,.55) }
  75%  { opacity: 1 }
  100% { opacity: 0; transform: translateY(calc(var(--dy) + 160px)) rotate(var(--r)) scale(.9) }
}
.ps-main.leaving {
  animation: none !important;
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.cfx { position: absolute; left: 0; top: 0; animation: cfX 1.6s cubic-bezier(.15,.75,.35,1) 0.2s both; }
.cfy { animation: cfY 1.6s linear 0.2s both; }
.ps-badge { animation: psPop 0.7s cubic-bezier(.2,1.3,.4,1) 0.15s both; }
.ps-r1 { animation: psRise 0.5s cubic-bezier(.2,.8,.2,1) 0.35s both; }
.ps-r2 { animation: psRise 0.5s cubic-bezier(.2,.8,.2,1) 0.45s both; }
.ps-r3 { animation: psRise 0.5s cubic-bezier(.2,.8,.2,1) 0.55s both; }
.ps-primary { transition: background 150ms ease; }
.ps-primary:hover { background: #bff27f !important; }
.ps-secondary { transition: background 150ms ease; }
.ps-secondary:hover { background: rgba(245,245,240,0.08) !important; }
.ps-ghost:hover { text-decoration: underline !important; text-underline-offset: 4px; }
@media (prefers-reduced-motion: reduce) {
  .cfx, .cfy { display: none; }
  .ps-main, .ps-badge, .ps-r1, .ps-r2, .ps-r3 {
    animation-duration: 1ms !important;
    animation-delay: 0s !important;
  }
}
`;


const btnBase: CSSProperties = { height: 48, boxSizing: "border-box", borderRadius: 16, fontSize: 16, fontWeight: 700, textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center" };

export default function SuccessPage() {
  return (
    <Suspense fallback={null}>
      <Success />
    </Suspense>
  );
}

function Success() {
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);
  const id = useSearchParams().get("id");
  const [v, setV] = useState<Vacante | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !/^\d+$/.test(id)) {
      router.replace("/recruiter/vacancies");
      return;
    }
    api<Vacante>(`/reclutador/vacantes/${id}`)
      .then((x) => (x.estado === "activa" ? setV(x) : router.replace(`/recruiter/vacancies/${x.id}`)))
      .catch((e) => setError(errorMessage(e)));
  }, [id, router]);

  const confetti = useMemo(
    () =>
      Array.from({ length: 28 }, (_, k) => {
        const a = (k / 28) * Math.PI * 2;
        const dist = 180 + ((k * 37) % 7) * 30;
        return {
          dx: Math.round(Math.cos(a) * dist),
          dy: Math.round(Math.sin(a) * dist * 0.6 - 120),
          r: (k % 2 ? 1 : -1) * (180 + k * 20),
          d: (k * 23) % 160,
          w: k % 3 ? 10 : 8,
          h: k % 3 ? 6 : 14,
          br: k % 4 === 0 ? "50%" : "2px",
          c: ["#abeb68", "#f5f5f0", "#ffd666", "#abeb68"][k % 4],
        };
      }),
    [],
  );


  // Fade the page out, then navigate. Plain <Link> still works without JS / with modifier keys.
  const navigate = (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    mainRef.current?.classList.add("leaving");
    window.setTimeout(() => router.push(href), reduce ? 0 : 220);
  };

  if (error) return <Page title="Vacante publicada"><ErrorBox message={error} /></Page>;
  if (!v) return <main className="m-pad" style={{ flex: 1, background: "#0b2a0e", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)" }} aria-busy="true" />;

  // Strip a trailing period so the sentence doesn't end up with "Jr.."
  const title = v.titulo.trim().replace(/\.+$/, "");
  const docs = v.documentos_requeridos.length;
  const tiles = [
    { value: v.fecha_limite ? fecha(v.fecha_limite) : "Sin fecha", label: "cierre de aplicaciones", bg: "#abeb68", fg: "#0d0d0d" },
    { value: String(v.preguntas.length), label: v.preguntas.length === 1 ? "pregunta para candidatos" : "preguntas para candidatos", bg: "#1a4a1e", fg: "#f5f5f0" },
    { value: String(docs), label: docs === 1 ? "documento que piden" : "documentos que piden", bg: "#1a4a1e", fg: "#f5f5f0" },
  ];

  return (
    <main
      ref={mainRef}
      className="ps-main m-pad"
      style={{ flex: 1, background: "#0b2a0e", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#f5f5f0", padding: "32px 40px 40px", boxSizing: "border-box", overflow: "hidden", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", position: "relative" }}
    >
      <style>{CSS}</style>

      {/* Badge + confetti — confetti is anchored to the badge center so it stays put however the page is centered */}
      <div style={{ position: "relative", width: 200, height: 200, flex: "none" }}>
        <span aria-hidden style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0, pointerEvents: "none", zIndex: 1 }}>
          {confetti.map((k, i) => (
            <span key={i} className="cfx" style={{ "--dx": `${k.dx}px`, animationDelay: `${k.d}ms` } as CSSProperties}>
              <span
                className="cfy"
                style={{
                  "--dy": `${k.dy}px`,
                  "--r": `${k.r}deg`,
                  animationDelay: `${k.d}ms`,
                  display: "block",
                  width: k.w,
                  height: k.h,
                  borderRadius: k.br,
                  background: k.c,
                } as CSSProperties}
              />
            </span>
          ))}
        </span>
        <div className="ps-badge" style={{ width: 200, height: 200, borderRadius: 100, background: "#1a4a1e", overflow: "hidden" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/mountain-badge.png" alt="" style={{ width: 200, height: 200, borderRadius: 100, objectFit: "cover", display: "block" }} />
        </div>
      </div>

      <h1 className="ps-r1" style={{ margin: "20px 0 0", fontSize: 72, fontWeight: 800, letterSpacing: "-0.055em", lineHeight: 1, color: "#f5f5f0" }}>
        Listo
      </h1>

      <p className="ps-r2" style={{ margin: "12px 0 0", maxWidth: 480, fontSize: 17, lineHeight: 1.45, color: "#d4ddd4" }}>
        Publicamos <b style={{ color: "#f5f5f0", fontWeight: 700 }}>{title}</b>. Los estudiantes ya la pueden ver en Descubrir; te avisamos en la campanita cuando alguien muestre interés.
      </p>

      <div className="ps-r2 m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(3, 200px)", gap: 12, marginTop: 20 }}>
        {tiles.map((t) => (
          <div key={t.label} style={{ padding: "14px 16px", borderRadius: 14, textAlign: "left", background: t.bg, color: t.fg }}>
            <p style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{t.value}</p>
            <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.3, opacity: 0.85 }}>{t.label}</p>
          </div>
        ))}
      </div>

      <div className="ps-r3" style={{ width: 380, maxWidth: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, marginTop: 24 }}>
        <Link href={`/recruiter/vacancies/${v.id}`} onClick={navigate(`/recruiter/vacancies/${v.id}`)} className="ps-primary" style={{ ...btnBase, width: "100%", background: "#abeb68", color: "#0d0d0d" }}>
          Ver la vacante
        </Link>
        <Link href="/recruiter/vacancies/new" onClick={navigate("/recruiter/vacancies/new")} className="ps-secondary" style={{ ...btnBase, width: "100%", border: "1.5px solid #f5f5f0", background: "transparent", color: "#f5f5f0" }}>
          Publicar otra vacante
        </Link>
        <span style={{ display: "flex", gap: 20, marginTop: 6 }}>
          <Link href="/recruiter/vacancies" onClick={navigate("/recruiter/vacancies")} className="ps-ghost" style={{ fontSize: 15, fontWeight: 600, color: "#abeb68", textDecoration: "none" }}>
            Mis vacantes
          </Link>
          <Link href="/recruiter/dashboard" onClick={navigate("/recruiter/dashboard")} className="ps-ghost" style={{ fontSize: 15, fontWeight: 600, color: "#abeb68", textDecoration: "none" }}>
            Volver al panel
          </Link>
        </span>
      </div>
    </main>
  );
}
