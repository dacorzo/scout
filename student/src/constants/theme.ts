/**
 * Scout brand tokens — same palette and type rules as the recruiter web app (CLAUDE.md).
 * React Native needs one fontFamily per weight (fontWeight alone won't pick an Inter face).
 */

export const colors = {
  forest: "#103713", // backgrounds, dark accents
  lime: "#abeb68", // main accent, CTAs, high match
  limeHover: "#bff27f",
  offWhite: "#f5f5f0", // sheets, light backgrounds
  ink: "#0d0d0d", // main text
  muted: "#6b6b6b", // secondary text
  border: "#e8e8e3",
  darkLime: "#3f7a1c", // high-match text
  amber: "#f0a500", // medium match, alerts
  lowMatch: "#a3a39d",
  forestDeep: "#0f2410", // second green surface (login/signup panels)
  forestField: "#1a4a1e", // inputs on green
  onForest: "rgba(245,245,240,0.75)",
  onForestMuted: "rgba(245,245,240,0.55)",
  // Auth / onboarding (student artboards)
  fieldBg: "#0b2a0e", // input background
  fieldBorder: "#3f6b43", // input border, unselected chips
  textMuted: "#b8c7b9", // labels, secondary text on green
  placeholder: "#9fb3a1",
  disabledBg: "#2c4a2f",
  disabledText: "#7f977f",
  error: "#ffb4a8",
  bodyOnForest: "#d4ddd4",
  hairline: "rgba(245,245,240,0.08)",
  divider: "rgba(245,245,240,0.18)",
  backBg: "rgba(16,55,19,0.78)",
  backBorder: "rgba(245,245,240,0.16)",
  // Home (student artboard "Inicio")
  card: "#1a4a1e", // cards on forest (same as forestField)
  cardPressed: "#215a26",
  cardRaised: "#2c5e31", // "Entrevistas" stat
  track: "#2c4a2f", // empty progress segments, chart track
  partial: "#4f8a3a", // partly filled profile segment
  emptyIcon: "#3f6b43",
  statusInterview: "#ffd666",
  statusClosed: "#c9cec9",
} as const;

/** The student app uses Inter (as in the artboards): 300 / 400 / 600 / 700 / 900. */
export const fonts = {
  light: "Inter_300Light", // labels, helper text, dividers
  regular: "Inter_400Regular",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  black: "Inter_900Black", // display headings, wordmark
} as const;

/**
 * Type scale. The personality comes from extreme contrast:
 * huge tight display vs. small, wide-tracked uppercase labels.
 * letterSpacing is in points in RN, so the web's em values are pre-multiplied by size.
 */
export const type = {
  display: { fontFamily: fonts.black, fontSize: 40, lineHeight: 42, letterSpacing: -1.2 },
  title: { fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: -0.84 },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, letterSpacing: 1.8, textTransform: "uppercase" as const },
} as const;


export type TypeVariant = keyof typeof type;

export const radius = { sm: 10, md: 15, lg: 24, pill: 999 } as const;
export const space = { gutter: 20 } as const;
