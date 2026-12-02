import { useEffect } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { ChevronLeft } from "@/components/icons";
import { colors, fonts } from "@/constants/theme";
import { getCompany } from "@/lib/companies";
import type { Job } from "@/lib/jobs";
import { rise } from "@/lib/motion";

const COVER_H = 320;
// Same smooth ease-in-out both ways: no bounce, gentle start and stop
const SLIDE = { duration: 420, easing: Easing.bezier(0.65, 0, 0.35, 1) };

/** Match tiers (CLAUDE.md): ≥ 85 high, 70–84 medium, < 70 low */
const matchColor = (m: number) => (m >= 85 ? colors.lime : m >= 70 ? colors.amber : colors.placeholder);

/**
 * Perfil de empresa. Rendered inside the vacancy detail card, so it has the same rounded top;
 * slides in from the right over it (navigating deeper, not a new modal) and back out on "‹ Vacante".
 */
export function CompanySheet({ company, onClose, onJobSelect }: { company: string; onClose: () => void; onJobSelect?: (job: Job) => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const c = getCompany(company);

  const x = useSharedValue(width);
  useEffect(() => {
    x.set(withTiming(0, SLIDE));
  }, [x]);
  const close = (then?: () => void) =>
    x.set(
      withTiming(width, SLIDE, (done) => {
        "worklet";
        if (done) scheduleOnRN(then ?? onClose);
      }),
    );
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  let i = 0; // entrance stagger
  const enter = () => rise(120 + i++ * 40, 350);

  const meta = [c.industry, c.size, c.hq].filter(Boolean).join(" · ");

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.page, slide]} accessibilityViewIsModal role="article" accessibilityLabel={`Perfil de ${c.name}`}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 32 + insets.bottom }} showsVerticalScrollIndicator={false}>
        <Svg width="100%" height={COVER_H} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="co" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#2c5e31" stopOpacity={0.6} />
              <Stop offset="1" stopColor={colors.forest} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={COVER_H} fill="url(#co)" />
        </Svg>

        <View style={{ paddingTop: 20, paddingHorizontal: 16, flexDirection: "row" }}>
          <Pressable onPress={() => close()} accessibilityRole="button" accessibilityLabel="Regresar a la vacante" style={({ pressed }) => [styles.back, pressed && { backgroundColor: "rgba(13,13,13,0.75)" }]}>
            <ChevronLeft size={16} color={colors.offWhite} strokeWidth={2.6} />
            <Text style={styles.backText}>Vacante</Text>
          </Pressable>
        </View>

        {/* ── Identity ── */}
        <Animated.View entering={enter()} style={styles.identity}>
          <View style={[styles.logo, { backgroundColor: c.avatar.bg }]}>
            <Text style={[styles.logoText, { color: c.avatar.color }]}>{c.initials}</Text>
          </View>
          <Text style={styles.name} accessibilityRole="header">{c.name}</Text>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
          {c.verified && <Text style={styles.verified} accessibilityLabel="Empresa verificada">✓ Empresa verificada</Text>}
        </Animated.View>

        {/* ── Numbers ── */}
        <Animated.View entering={enter()} style={styles.grid}>
          <Tile value={`${c.responseRate}%`} label="tasa de respuesta" lime />
          <Tile value={c.responseTime} label="tiempo típico de respuesta" />
          <Tile value={String(c.jobs.length)} label={c.jobs.length === 1 ? "vacante abierta" : "vacantes abiertas"} />
          {c.hired ? <Tile value={c.hired} label="estudiantes contratados" /> : <View style={{ width: "47%", flexGrow: 1 }} />}
        </Animated.View>

        {/* ── Cómo es trabajar aquí ── */}
        <Animated.View entering={enter()} style={styles.section}>
          <Text style={styles.label} accessibilityRole="header">Cómo es trabajar aquí</Text>
          <Text style={styles.body}>{c.about}</Text>
          {c.values.length > 0 && <Text style={styles.values}>{c.values.join(" · ")}</Text>}
        </Animated.View>

        {c.careers.length > 0 && (
          <Animated.View entering={enter()} style={styles.section}>
            <Text style={styles.label} accessibilityRole="header">Carreras que buscan</Text>
            <Text style={styles.careers}>{c.careers.join(" · ")}</Text>
          </Animated.View>
        )}

        {/* ── Vacantes abiertas ── */}
        <Animated.View entering={enter()} style={styles.section}>
          <Text style={styles.label} accessibilityRole="header">Vacantes abiertas ({c.jobs.length})</Text>
          {c.jobs.length === 0 ? (
            <Text style={styles.none}>Sin vacantes activas por el momento.</Text>
          ) : (
            <View style={{ gap: 10 }}>
              {c.jobs.map((j) => (
                <Pressable
                  key={j.id}
                  onPress={() => (onJobSelect ? close(() => onJobSelect(j)) : undefined)}
                  accessibilityRole="button"
                  accessibilityLabel={`${j.title}, ${j.match}% de match`}
                  style={({ pressed }) => [styles.job, pressed && { backgroundColor: colors.cardPressed }]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.jobTitle} numberOfLines={2}>{j.title}</Text>
                    <Text style={styles.jobMeta}>{[j.mode, j.mode !== "Remoto" ? (j.city === "Ciudad de México" ? "CDMX" : j.city) : null].filter(Boolean).join(" · ")}</Text>
                  </View>
                  <Text style={[styles.jobMatch, { color: matchColor(j.match) }]}>{j.match}%</Text>
                </Pressable>
              ))}
            </View>
          )}
        </Animated.View>

        {c.website && (
          <Pressable onPress={() => Linking.openURL(`https://${c.website}`)} accessibilityRole="link" style={{ alignSelf: "center", marginTop: 32, padding: 8 }}>
            {({ pressed }) => <Text style={[styles.website, pressed && { textDecorationLine: "underline" }]}>{c.website}</Text>}
          </Pressable>
        )}
      </ScrollView>
    </Animated.View>
  );
}

function Tile({ value, label, lime }: { value: string; label: string; lime?: boolean }) {
  return (
    <View style={[styles.tile, { backgroundColor: lime ? colors.lime : colors.card }]} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={[styles.tileValue, { color: lime ? colors.ink : colors.offWhite }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[styles.tileLabel, { color: lime ? colors.ink : colors.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.forest },
  back: { height: 36, paddingLeft: 10, paddingRight: 14, borderRadius: 18, backgroundColor: "rgba(13,13,13,0.55)", flexDirection: "row", alignItems: "center", gap: 6 },
  backText: { fontFamily: fonts.bold, fontSize: 14, color: colors.offWhite },

  identity: { marginTop: 110, alignItems: "center", paddingHorizontal: 24 },
  logo: { width: 62, height: 62, borderRadius: 10, borderWidth: 2, borderColor: colors.lime, alignItems: "center", justifyContent: "center" },
  logoText: { fontFamily: fonts.black, fontSize: 20, letterSpacing: -0.4 },
  name: { marginTop: 14, fontFamily: fonts.black, fontSize: 22, letterSpacing: -0.66, color: colors.offWhite, textAlign: "center" },
  meta: { marginTop: 6, fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, textAlign: "center" },
  verified: { marginTop: 8, fontFamily: fonts.regular, fontSize: 11, letterSpacing: 1.4, textTransform: "uppercase", color: colors.lime },

  grid: { marginTop: 28, paddingHorizontal: 14, flexDirection: "row", flexWrap: "wrap", gap: 11 },
  tile: { width: "47%", flexGrow: 1, minHeight: 107, borderRadius: 12, paddingTop: 18, paddingBottom: 14, paddingHorizontal: 18, justifyContent: "space-between" },
  tileValue: { fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: -1.1 },
  tileLabel: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 15 },

  section: { marginTop: 30, paddingHorizontal: 16 },
  label: { marginBottom: 12, fontFamily: fonts.light, fontSize: 12, letterSpacing: 2.2, textTransform: "uppercase", color: colors.textMuted },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.offWhite },
  values: { marginTop: 12, fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  careers: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.offWhite },
  none: { paddingVertical: 16, fontFamily: fonts.light, fontSize: 14, color: colors.placeholder, textAlign: "center" },

  job: { paddingVertical: 14, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.card, flexDirection: "row", alignItems: "center", gap: 12 },
  jobTitle: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 19, color: colors.offWhite },
  jobMeta: { marginTop: 2, fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  jobMatch: { fontFamily: fonts.black, fontSize: 16, letterSpacing: -0.32 },
  website: { fontFamily: fonts.regular, fontSize: 13, color: colors.lime },
});
