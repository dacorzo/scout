import { MOCK_COMPANY, MOCK_VACANCIES } from "@/lib/mock-data";

const METRICS = [
  { label: "Visitas al perfil", value: "847", unit: "esta semana", delta: "+12% vs semana anterior" },
  { label: "Estudiantes que guardaron tu empresa", value: "203", unit: "en total", delta: "+18 esta semana" },
  { label: "Vistas a tus vacantes", value: "1,240", unit: "esta semana", delta: "+9% vs semana anterior" },
  { label: "Tasa de aplicación", value: "34%", unit: "de quienes ven tus vacantes", delta: "+3 pts vs mes anterior", highlight: true },
];

const INFO_ROWS = [
  { label: "Sitio web", value: "techwave.mx" },
  { label: "Industria", value: "Tecnología · Software" },
  { label: "Tamaño", value: "20–50 personas" },
  { label: "Ciudad", value: "Ciudad de México" },
  { label: "Fundación", value: "2019" },
];

const SOCIAL_ROWS = [
  { label: "LinkedIn", value: "linkedin.com/company/techwave" },
  { label: "Instagram", value: "@techwave.mx" },
  { label: "Correo", value: "talento@techwave.mx" },
];

const CULTURE_TAGS = ["Aprendizaje continuo", "Transparencia", "Impacto"];
const CAREER_TAGS = ["Economía", "Actuaría", "Ciencia de Datos", "Ingeniería Industrial"];

function Tag({ label }: { label: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", height: 34, padding: "0 12px", background: "#f5f5f0", border: "1px solid #e8e8e3", borderRadius: 4, fontSize: 15, color: "#0d0d0d" }}>
      {label}
    </span>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "150px minmax(0,1fr)", gap: 16, alignItems: "center", minHeight: 48, borderBottom: "1px solid #e8e8e3" }}>
      <dt style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" as const, color: "#6b6b6b" }}>{label}</dt>
      <dd style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "#0d0d0d", textAlign: "right" as const }}>{value}</dd>
    </div>
  );
}

export default function CompanyPage() {
  const activeVacancies = MOCK_VACANCIES.filter((v) => v.status === "active");
  const company = MOCK_COMPANY;
  const logoIni = company.name.split(/\s+/).slice(0, 2).map((w: string) => w[0]).join("").toUpperCase();

  return (
    <div style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", overflow: "hidden" }}>

      {/* Hero cover */}
      <div style={{ position: "relative", height: 220, background: "#103713", overflow: "hidden" }}>
        <svg viewBox="0 0 1440 220" preserveAspectRatio="xMidYMid slice" width="100%" height="220" aria-hidden="true" style={{ display: "block", opacity: 0.55 }}>
          <rect width="1440" height="220" fill="#bfe0c8" />
          <circle cx="200" cy="60" r="28" fill="#f5f5f0" />
          <polygon points="0,165 200,80 400,120 600,70 800,110 1000,60 1200,100 1440,75 1440,165" fill="#7fae8a" />
          <polygon points="0,165 180,110 350,140 550,100 750,130 950,90 1150,120 1350,95 1440,105 1440,165" fill="#3f6b43" />
          <rect x="0" y="165" width="1440" height="60" fill="#103713" />
        </svg>
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, #103713 0%, rgba(16,55,19,0.85) 35%, rgba(16,55,19,0.15) 100%)" }} />
      </div>

      {/* Logo + name row */}
      <div style={{ padding: "0 40px", display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 24, alignItems: "end" }}>
        <div style={{ position: "relative", zIndex: 2, marginTop: -56, width: 112, height: 112, boxSizing: "border-box" as const, borderRadius: 25, border: "4px solid #f5f5f0", background: "#abeb68", color: "#103713", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, fontWeight: 900, letterSpacing: "-0.05em", boxShadow: "0 12px 28px rgba(0,0,0,0.15)" }}>
          {logoIni}
        </div>
        <div style={{ paddingTop: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" as const }}>
            <span style={{ fontSize: 38, fontWeight: 900, letterSpacing: "-0.045em", lineHeight: 1.1, color: "#0d0d0d" }}>{company.name}</span>
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" as const, color: "#3f7a1c" }}>✓ Empresa verificada</span>
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 16, fontWeight: 400, color: "#4d4d4d" }}>Tecnología · 20–50 personas · Ciudad de México</p>
        </div>
      </div>

      {/* Metrics strip — solo tú ves esto */}
      <div style={{ marginTop: 28, background: "#f0ece0", padding: "20px 40px", display: "grid", gridTemplateColumns: "auto repeat(4, minmax(0,1fr))", alignItems: "center" }}>
        <p style={{ margin: 0, paddingRight: 28, display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" as const, color: "#6b6b6b" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3.2 3.7" /><path d="M6.6 6.6C4.4 8 3 12 3 12s4 6 9 6a8.6 8.6 0 0 0 4-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
          Solo tú ves esto
        </p>
        {METRICS.map((m) => (
          <div key={m.label} style={{ padding: "2px 24px", borderLeft: "1px solid #ddd8c8" }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "#4d4d4d" }}>{m.label}</p>
            <p style={{ margin: "4px 0 0", display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ fontSize: 30, fontWeight: 900, letterSpacing: "-0.04em", lineHeight: 1, color: m.highlight ? "#3f7a1c" : "#0d0d0d" }}>{m.value}</span>
              <span style={{ fontSize: 13, fontWeight: 300, color: "#6b6b6b" }}>{m.unit}</span>
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 12, fontWeight: 600, color: "#103713" }}>{m.delta}</p>
          </div>
        ))}
      </div>

      {/* Main content */}
      <div style={{ padding: "40px 40px 64px", display: "grid", gridTemplateColumns: "minmax(0,60fr) minmax(0,40fr)", gap: 56, alignItems: "start" }}>

        {/* Left column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 44 }}>

          {/* Sobre la empresa */}
          <section>
            <h2 style={{ margin: "0 0 14px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" as const, color: "#3f7a1c" }}>Sobre la empresa</h2>
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: "#262626" }}>
              {company.description ?? "TechWave ayuda a empresas en México a construir productos digitales de alto impacto. Somos un equipo de ingenieros, diseñadores y científicos de datos con más de 40 clientes en Latinoamérica."}
            </p>
          </section>

          {/* Cómo es trabajar aquí */}
          <section style={{ background: "#ffffff", border: "1px solid #e8e8e3", borderRadius: 16, padding: 24 }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 900, letterSpacing: "-0.02em" }}>Cómo es trabajar aquí</h2>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "#262626" }}>
              Equipos pequeños, problemas reales desde la primera semana y una cultura donde preguntar no da pena. Trabajamos híbrido desde la Roma Norte, los jueves hacemos demos de lo que aprendimos y cada practicante tiene una mentora asignada.
            </p>
            <div style={{ marginTop: 18, display: "flex", flexWrap: "wrap" as const, gap: 8, alignItems: "center" }}>
              {CULTURE_TAGS.map((t) => <Tag key={t} label={t} />)}
              <button style={{ border: 0, background: "transparent", padding: "0 4px", fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: "#0d0d0d", cursor: "pointer" }}>+ Agregar</button>
            </div>
          </section>

          {/* Carreras que buscan */}
          <section>
            <h2 style={{ margin: "0 0 14px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" as const, color: "#3f7a1c" }}>Carreras que buscan</h2>
            <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 8, alignItems: "center" }}>
              {CAREER_TAGS.map((t) => <Tag key={t} label={t} />)}
              <button style={{ border: 0, background: "transparent", padding: "0 4px", fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: "#0d0d0d", cursor: "pointer" }}>+ Agregar</button>
            </div>
          </section>

          {/* Vacantes abiertas */}
          <section>
            <h2 style={{ margin: "0 0 14px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" as const, color: "#3f7a1c", display: "flex", alignItems: "baseline", gap: 10 }}>
              Vacantes abiertas <span style={{ fontSize: 14, fontWeight: 400, letterSpacing: 0, textTransform: "none" as const, color: "#6b6b6b" }}>{activeVacancies.length} activas</span>
            </h2>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", borderTop: "1px solid #e8e8e3" }}>
              {activeVacancies.map((v) => (
                <li key={v.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 24, alignItems: "center", padding: "16px 0", borderBottom: "1px solid #e8e8e3" }}>
                  <span>
                    <span style={{ display: "block", fontSize: 17, fontWeight: 700 }}>{v.title}</span>
                    <span style={{ display: "block", marginTop: 3, fontSize: 14, fontWeight: 300, color: "#6b6b6b" }}>{v.area} · CDMX · Híbrido</span>
                  </span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: "#a3a39d" }}>— %</span>
                  <a href={`/recruiter/vacancies/${v.id}`} style={{ fontSize: 15, fontWeight: 600, color: "#0d0d0d", textDecoration: "none" }}>Ver vacante →</a>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right column */}
        <aside style={{ display: "flex", flexDirection: "column", gap: 40 }}>

          {/* Información general */}
          <section>
            <h2 style={{ margin: "0 0 14px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" as const, color: "#3f7a1c" }}>Información general</h2>
            <dl style={{ margin: 0 }}>
              {INFO_ROWS.map((r) => <InfoRow key={r.label} label={r.label} value={r.value} />)}
            </dl>
          </section>

          {/* Redes y contacto */}
          <section>
            <h2 style={{ margin: "0 0 14px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" as const, color: "#3f7a1c" }}>Redes y contacto</h2>
            <dl style={{ margin: 0 }}>
              {SOCIAL_ROWS.map((r) => <InfoRow key={r.label} label={r.label} value={r.value} />)}
            </dl>
          </section>

          {/* Así te ven los estudiantes */}
          <section style={{ background: "#103713", color: "#f5f5f0", borderRadius: 16, padding: 24 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, letterSpacing: "-0.02em" }}>Así te ven los estudiantes</h2>
            <div style={{ marginTop: 18, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div style={{ padding: 18, borderRadius: 12, background: "#abeb68", color: "#0d0d0d" }}>
                <span style={{ display: "block", fontSize: 40, fontWeight: 900, letterSpacing: "-0.05em", lineHeight: 1 }}>92%</span>
                <span style={{ display: "block", marginTop: 8, fontSize: 14, fontWeight: 400 }}>Tasa de respuesta</span>
              </div>
              <div style={{ padding: 18, borderRadius: 12, background: "#1a4a1e" }}>
                <span style={{ display: "block", fontSize: 40, fontWeight: 900, letterSpacing: "-0.05em", lineHeight: 1 }}>2.3 días</span>
                <span style={{ display: "block", marginTop: 8, fontSize: 14, fontWeight: 300, color: "#d4ddd4" }}>Tiempo típico de respuesta</span>
              </div>
            </div>
            <p style={{ margin: "14px 0 0", fontSize: 13, fontWeight: 300, lineHeight: 1.5, color: "#b8c7b9" }}>Basado en tus últimas 30 interacciones. Los estudiantes ven estas cifras en tu perfil.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}