import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { ChevronLeft } from "@/components/icons";
import { colors, fonts } from "@/constants/theme";

/**
 * Building blocks for the full-screen application status pages (Entrevista, Postulación
 * cerrada…): back arrow + status pill, company row, headline, company message, buttons.
 */

export function BackArrow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Regresar" hitSlop={8} style={({ pressed }) => [styles.back, pressed && { backgroundColor: "rgba(245,245,240,0.08)" }]}>
      <ChevronLeft size={24} color={colors.offWhite} strokeWidth={2.2} />
    </Pressable>
  );
}

export function StatusHeader({ onBack, label, bg, color }: { onBack: () => void; label: string; bg: string; color: string }) {
  return (
    <View style={styles.headerRow}>
      <BackArrow onPress={onBack} />
      <View style={[styles.badge, { backgroundColor: bg }]}>
        <Text style={[styles.badgeText, { color }]}>{label}</Text>
      </View>
    </View>
  );
}

/** Company logo (or its initial) + name + role. With `onPress`, it opens the company's profile. */
export function CompanyRow({ company, role, bg, color, logo, onPress }: { company: string; role: string; bg: string; color: string; logo?: string | null; onPress?: () => void }) {
  const body = (
    <>
      <View style={[styles.avatar, { backgroundColor: bg, overflow: "hidden" }]}>
        {logo ? <Image source={{ uri: logo }} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Text style={[styles.avatarText, { color }]}>{company[0]}</Text>}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.company, onPress && { color: colors.lime }]}>{company}{onPress ? " ›" : ""}</Text>
        <Text style={styles.role}>{role}</Text>
      </View>
    </>
  );
  if (!onPress) return <View style={styles.companyRow}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`Ver perfil de ${company}`} style={({ pressed }) => [styles.companyRow, pressed && { opacity: 0.7 }]}>
      {body}
    </Pressable>
  );
}

export function Headline({ title, sub }: { title: string; sub?: string }) {
  return (
    <>
      <Text style={styles.headline} accessibilityRole="header">{title}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </>
  );
}

/** "Mensaje de la empresa" card: quoted message, then chips or a signature */
export function MessageCard({ message, footer }: { message: string; footer?: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>Mensaje de la empresa</Text>
      <Text style={styles.quote}>“{message}”</Text>
      {footer}
    </View>
  );
}

export function Chips({ items }: { items: string[] }) {
  return (
    <View style={styles.chips}>
      {items.map((c) => (
        // Emojis are decoration: screen readers get the words only ("30 min", not "cronómetro 30 min")
        <View key={c} style={styles.chip} accessible accessibilityLabel={c.replace(/\p{Extended_Pictographic}\uFE0F?\s*/gu, "")}>
          <Text style={styles.chipText}>{c}</Text>
        </View>
      ))}
    </View>
  );
}

export function StatusButton({ label, lime, external, onPress }: { label: string; lime?: boolean; external?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        lime ? { backgroundColor: pressed ? colors.limeHover : colors.lime } : [styles.ghost, pressed && { backgroundColor: "rgba(245,245,240,0.06)" }],
      ]}
    >
      <Text style={[styles.buttonText, { color: lime ? colors.ink : colors.offWhite }]}>{label}</Text>
      {external && (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M7 17L17 7M9 7h8v8" />
        </Svg>
      )}
    </Pressable>
  );
}

export const statusStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  note: { fontFamily: fonts.light, fontSize: 13, color: colors.textMuted, textAlign: "center" },
});

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { width: 44, height: 44, borderRadius: 22, marginLeft: -10, alignItems: "center", justifyContent: "center" },
  badge: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999 },
  badgeText: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, textTransform: "uppercase" },

  companyRow: { marginTop: 22, flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: fonts.black, fontSize: 20 },
  company: { fontFamily: fonts.bold, fontSize: 15, color: colors.offWhite },
  role: { fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },

  headline: { marginTop: 26, fontFamily: fonts.black, fontSize: 34, lineHeight: 36, letterSpacing: -1.2, color: colors.offWhite },
  sub: { marginTop: 12, fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.bodyOnForest },

  card: { marginTop: 24, padding: 18, borderRadius: 20, backgroundColor: colors.card },
  cardLabel: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.7, textTransform: "uppercase", color: colors.lime },
  quote: { marginTop: 10, fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.offWhite },
  chips: { marginTop: 14, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "rgba(245,245,240,0.08)" },
  chipText: { fontFamily: fonts.regular, fontSize: 13, color: colors.offWhite },

  button: { height: 54, borderRadius: 27, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ghost: { borderWidth: 1.5, borderColor: "rgba(245,245,240,0.25)" },
  buttonText: { fontFamily: fonts.bold, fontSize: 17 },
});
