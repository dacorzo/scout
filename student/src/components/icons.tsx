import Svg, { Circle, Path, Polyline, Rect } from "react-native-svg";

type IconProps = { size?: number; color?: string; strokeWidth?: number };

/** Line icons (lucide-style, 24×24 grid). */
function Line({ size = 20, color = "#f5f5f0", strokeWidth = 2, children }: IconProps & { children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

export const ChevronLeft = (p: IconProps) => <Line strokeWidth={2.2} {...p}><Path d="M15 5l-7 7 7 7" /></Line>;
export const ChevronDown = (p: IconProps) => <Line {...p}><Polyline points="6 9 12 15 18 9" /></Line>;
export const Search = (p: IconProps) => <Line {...p}><Circle cx="11" cy="11" r="7" /><Path d="M21 21l-4.35-4.35" /></Line>;
export const Plus = (p: IconProps) => <Line {...p}><Path d="M12 5v14M5 12h14" /></Line>;
export const Close = (p: IconProps) => <Line {...p}><Path d="M18 6L6 18M6 6l12 12" /></Line>;
export const Check = (p: IconProps) => <Line strokeWidth={3} {...p}><Path d="M5 12l5 5 9-10" /></Line>;
export const Person = (p: IconProps) => <Line {...p}><Circle cx="12" cy="8" r="4" /><Path d="M4 21a8 8 0 0 1 16 0" /></Line>;
export const FileIcon = (p: IconProps) => <Line {...p}><Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><Path d="M14 3v5h5" /></Line>;
export const LinkIcon = (p: IconProps) => (
  <Line {...p}>
    <Path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <Path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </Line>
);
export const Pencil = (p: IconProps) => <Line {...p}><Path d="M4 20h4L19 9l-4-4L4 16z" /></Line>;
export const Calendar = (p: IconProps) => <Line {...p}><Rect x="3" y="5" width="18" height="16" rx="2" /><Path d="M16 3v4M8 3v4M3 10h18" /></Line>;
export const Eye = (p: IconProps) => <Line {...p}><Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><Circle cx="12" cy="12" r="3" /></Line>;
export const EyeOff = (p: IconProps) => (
  <Line {...p}>
    <Path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c6.4 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
    <Path d="M6.61 6.61A18.4 18.4 0 0 0 2 12s3.6 8 10 8a9.7 9.7 0 0 0 5.39-1.61" />
    <Path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
    <Path d="M2 2l20 20" />
  </Line>
);

export function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

export function AppleLogo({ size = 18, color = "#f5f5f0" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M16.37 12.6c-.02-2.33 1.9-3.45 1.99-3.5-1.09-1.59-2.78-1.8-3.38-1.83-1.44-.15-2.81.85-3.54.85-.73 0-1.86-.83-3.06-.81-1.57.02-3.02.92-3.83 2.33-1.63 2.83-.42 7.02 1.17 9.31.78 1.12 1.7 2.38 2.91 2.34 1.17-.05 1.61-.76 3.02-.76 1.41 0 1.81.76 3.05.73 1.26-.02 2.06-1.14 2.83-2.27.89-1.3 1.26-2.56 1.28-2.62-.03-.01-2.45-.94-2.47-3.73zM14.05 5.75c.64-.78 1.08-1.86.96-2.94-.93.04-2.05.62-2.71 1.39-.6.69-1.12 1.79-.98 2.85 1.04.08 2.09-.53 2.73-1.3z" />
    </Svg>
  );
}

// Home + bottom nav (stroke 1.8 in the artboard)
export const Bell = (p: IconProps) => <Line strokeWidth={1.8} {...p}><Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></Line>;
export const ArrowRight = (p: IconProps) => <Line {...p}><Path d="M5 12h14M13 6l6 6-6 6" /></Line>;
export const HomeIcon = (p: IconProps) => <Line strokeWidth={1.8} {...p}><Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></Line>;
export const Compass = (p: IconProps) => <Line strokeWidth={1.8} {...p}><Path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM15.5 8.5l-2 5-5 2 2-5z" /></Line>;
export const Bookmark = (p: IconProps) => <Line strokeWidth={1.8} {...p}><Path d="M6 3h12v18l-6-4-6 4z" /></Line>;
export const ProfileIcon = (p: IconProps) => <Line strokeWidth={1.8} {...p}><Path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7" /></Line>;
export const Briefcase = (p: IconProps) => <Line strokeWidth={1.6} {...p}><Rect x="3" y="7" width="18" height="13" rx="2" /><Path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M3 13h18" /></Line>;
export const Sparkles = (p: IconProps) => (
  <Line strokeWidth={1.6} {...p}>
    <Path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    <Path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </Line>
);

// Descubrir
export const Sliders = (p: IconProps) => <Line {...p}><Path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><Circle cx="16" cy="6" r="2" /><Circle cx="10" cy="12" r="2" /><Circle cx="18" cy="18" r="2" /></Line>;
export const GridIcon = (p: IconProps) => (
  <Line {...p}>
    <Rect x="3" y="3" width="7" height="7" rx="1" /><Rect x="14" y="3" width="7" height="7" rx="1" />
    <Rect x="3" y="14" width="7" height="7" rx="1" /><Rect x="14" y="14" width="7" height="7" rx="1" />
  </Line>
);
export const StackIcon = (p: IconProps) => (
  <Line {...p}>
    <Rect x="2" y="14" width="20" height="6" rx="2" />
    <Rect x="4" y="9" width="16" height="6" rx="2" opacity={0.6} />
    <Rect x="6" y="4" width="12" height="6" rx="2" opacity={0.3} />
  </Line>
);
export function StarFill({ size = 20, color = "#abeb68" }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}><Path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z" /></Svg>;
}
export function HeartFill({ size = 26, color = "#0d0d0d" }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}><Path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.2 0 3.7 1.2 5.3 3.1 1.6-1.9 3.1-3.1 5.3-3.1 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z" /></Svg>;
}
