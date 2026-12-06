import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Shared empty state: lookout-tower illustration, a display title, one line of body
 * and an optional lime CTA. "lg" is the Panel's hero; "md" is for list screens.
 */
export default function EmptyState({
  title,
  body,
  cta,
  points,
  size = "md",
  headingLevel = 2,
}: {
  title: string;
  body: ReactNode;
  cta?: { href: string; label: string };
  /** Short reassurances under the CTA (lime left rule) */
  points?: string[];
  size?: "lg" | "md";
  headingLevel?: 2 | 3;
}) {
  const lg = size === "lg";
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: lg ? "24px 0 16px" : "32px 16px" }}>
      <style>{`
        .es-cta { transition: background 150ms; }
        .es-cta:hover { background: #bff27f !important; }
        .es-cta:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
      `}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/empty-lookout.jpg"
        alt=""
        width={lg ? 300 : 168}
        height={lg ? 300 : 168}
        style={{ display: "block", width: lg ? "min(300px, 70vw)" : 168, height: "auto", borderRadius: "50%" }}
      />
      <H style={{ margin: lg ? "32px 0 0" : "24px 0 0", fontSize: lg ? 40 : 26, fontWeight: 800, letterSpacing: lg ? "-0.045em" : "-0.035em", lineHeight: 1.05, color: "#0d0d0d" }}>{title}</H>
      <p style={{ margin: "12px 0 0", maxWidth: lg ? 540 : 420, fontSize: lg ? 16 : 14, lineHeight: 1.55, color: "#4d4d4d" }}>{body}</p>
      {cta && (
        <Link href={cta.href} className="es-cta" style={{ marginTop: lg ? 28 : 20, height: lg ? 50 : 44, padding: "0 22px", borderRadius: 12, background: "#abeb68", color: "#0d0d0d", fontSize: 15, fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
          {cta.label}
        </Link>
      )}
      {points && (
        <ul style={{ margin: "36px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          {points.map((p) => (
            <li key={p} style={{ paddingLeft: 16, borderLeft: "2px solid #abeb68", fontSize: 13, lineHeight: 1.4, color: "#4d4d4d" }}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
