/**
 * Plain company-profile data, safe to import from Server Components
 * (company-profile.ts reads the session, which is client-only).
 */

export interface CompanyProfile {
  about: string;
  culture: string;
  cultureTags: string[];
  careers: string[];
  website: string;
  industry: string;
  size: string;
  city: string;
  founded: string;
  linkedin: string;
  instagram: string;
  email: string;
  /** Data URLs of uploaded images (mock storage); empty = default artwork */
  logo: string;
  cover: string;
}

export const COMPANY_SIZES = [
  "1–10 personas",
  "11–20 personas",
  "20–50 personas",
  "51–200 personas",
  "201–1,000 personas",
  "Más de 1,000 personas",
];

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  about:
    "TechWave ayuda a empresas en México a construir productos digitales de alto impacto. Somos un equipo de ingenieros, diseñadores y científicos de datos con más de 40 clientes en Latinoamérica.",
  culture:
    "Equipos pequeños, problemas reales desde la primera semana y una cultura donde preguntar no da pena. Trabajamos híbrido desde la Roma Norte, los jueves hacemos demos de lo que aprendimos y cada practicante tiene una mentora asignada.",
  cultureTags: ["Aprendizaje continuo", "Transparencia", "Impacto"],
  careers: ["Economía", "Actuaría", "Ciencia de Datos", "Ingeniería Industrial"],
  website: "techwave.mx",
  industry: "Tecnología · Software",
  size: "20–50 personas",
  city: "Ciudad de México",
  founded: "2019",
  linkedin: "linkedin.com/company/techwave",
  instagram: "@techwave.mx",
  email: "talento@techwave.mx",
  logo: "",
  cover: "",
};
