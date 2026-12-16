import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFrameDimensions } from "@/components/WebFrame";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { ChevronLeft } from "@/components/icons";
import { colors, fonts } from "@/constants/theme";
import { errorMessage } from "@/lib/api";
import { getCompany } from "@/lib/companies";
import { findJob, type Job } from "@/lib/jobs";
import { fetchCompany, type LiveCompany } from "@/lib/live";
import { rise } from "@/lib/motion";

const COVER_H = 320;
// Same smooth ease-in-out both ways: no bounce, gentle start and stop
const SLIDE = { duration: 420, easing: Easing.bezier(0.65, 0, 0.35, 1) };

/** Match tiers (CLAUDE.md): ≥ 85 high, 70–84 medium, < 70 low */
const matchColor = (m: number) => (m >= 70 ? colors.lime : m >= 50 ? colors.amber : colors.placeholder); // alta ≥ 70 · media 50–69 · baja ≤ 49

/**
 * Perfil de empresa. Rendered inside the vacancy detail card, so it has the same rounded top;
 * slides in from the right over it (navigating deeper, not a new modal) and back out on "‹ Vacante".
 */
/** What the page shows, from the backend (real vacancies) or from the example data */
type View_ = {
  name: string;
  initials: string;
  logo: string | null;
  cover: string | null;
  avatar: { bg: string; color: string };
  meta: string;
  verified: boolean;
  response: string;
  responseTime: string;
  hired?: string;
  about: string;
  values: string[];
  careers: string[];
  benefits: string[];
  website?: string;
  jobs: { id: string; title: string; meta: string; match: number }[];
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
const placeOf = (j: { mode: string; city: string }) => [j.mode, j.mode !== "Remoto" ? (j.city === "Ciudad de México" ? "CDMX" : j.city) : null].filter(Boolean).join(" · ");

function fromLive(c: LiveCompany, avatar?: { bg: string; color: string }): View_ {
  return {
    name: c.name,
    initials: initialsOf(c.name),
    logo: c.logo,
    cover: c.cover,
    avatar: avatar ?? { bg: "#2c5e31", color: "#abeb68" },
    meta: [c.industry, c.size, c.hq].filter(Boolean).join(" · "),
    verified: true, // students only see verified companies
    response: c.responseRate === null ? "—" : `${c.responseRate}%`,
    responseTime: c.responseDays === null ? "—" : c.responseDays <= 1 ? "1 día" : `${c.responseDays} días`,
    about: c.about || "Esta empresa aún no cuenta cómo es trabajar ahí.",
    values: c.values,
    careers: c.careers,
    benefits: c.benefits,
    website: c.website,
    jobs: c.jobs.map((j) => ({ id: j.id, title: j.title, meta: placeOf(j), match: j.match })),
  };
}

function fromExample(name: string): View_ {
  const c = getCompany(name);
  return {
    name: c.name,
    initials: c.initials,
    logo: null,
    cover: null,
    avatar: c.avatar,
    meta: [c.industry, c.size, c.hq].filter(Boolean).join(" · "),
    verified: c.verified,
    response: `${c.responseRate}%`,
    responseTime: c.responseTime,
    hired: c.hired,
    about: c.about,
    values: c.values,
    careers: c.careers,
    benefits: [],
    website: c.website,
    jobs: c.jobs.map((j) => ({ id: j.id, title: j.title, meta: placeOf(j), match: j.match })),
  };
}

/** `standalone`: opened over a full screen (Entrevista, Oferta), so the back button clears the status bar */
export function CompanySheet({ company, companyId, avatar, onClose, onJobSelect, standalone }: { company: string; companyId?: number; avatar?: { bg: string; color: string }; onClose: () => void; onJobSelect?: (job: Job) => void; standalone?: boolean }) {
  const { width } = useFrameDimensions();
  const insets = useSafeAreaInsets();
  // Real vacancies carry their company's id: its profile comes from the backend
  const [live, setLive] = useState<View_ | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [firstAvatar] = useState(avatar);
  useEffect(() => {
    if (!companyId) return;
    let on = true;
    fetchCompany(companyId)
      .then((c) => on && setLive(fromLive(c, firstAvatar)))
      .catch((e) => on && setError(errorMessage(e)));
    return () => {
      on = false;
    };
  }, [companyId, firstAvatar]);
  const c = companyId ? live : fromExample(company);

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

  const meta = c?.meta ?? "";

  if (!c)
    return (
      <Animated.View style={[StyleSheet.absoluteFill, styles.page, slide]} accessibilityViewIsModal accessibilityLabel={`Perfil de ${company}`}>
        <View style={{ paddingTop: standalone ? Math.max(20, insets.top + 8) : 20, paddingHorizontal: 16, flexDirection: "row" }}>
          <Pressable onPress={() => close()} accessibilityRole="button" accessibilityLabel="Regresar a la vacante" style={({ pressed }) => [styles.back, pressed && { backgroundColor: "rgba(13,13,13,0.75)" }]}>
            <ChevronLeft size={16} color={colors.offWhite} strokeWidth={2.6} />
            <Text style={styles.backText}>Vacante</Text>
          </Pressable>
        </View>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 }}>
          {error ? (
            <>
              <Text style={styles.name}>{company}</Text>
              <Text style={[styles.none, { paddingVertical: 0 }]}>{error}</Text>
            </>
          ) : (
            <ActivityIndicator color={colors.lime} accessibilityLabel="Cargando el perfil de la empresa" />
          )}
        </View>
      </Animated.View>
    );

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.page, slide]} accessibilityViewIsModal role="article" accessibilityLabel={`Perfil de ${c.name}`}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 32 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* The company's cover, fading into the page (like the student's Perfil) */}
        {c.cover && <Image source={{ uri: c.cover }} contentFit="cover" style={[StyleSheet.absoluteFill, { height: COVER_H }]} accessibilityIgnoresInvertColors />}
        <Svg width="100%" height={COVER_H} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="co" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.cover ? colors.forest : "#2c5e31"} stopOpacity={c.cover ? 0 : 0.6} />
              <Stop offset="0.55" stopColor={colors.forest} stopOpacity={c.cover ? 0.35 : 0.8} />
              <Stop offset="1" stopColor={colors.forest} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={COVER_H} fill="url(#co)" />
        </Svg>

        <View style={{ paddingTop: standalone ? Math.max(20, insets.top + 8) : 20, paddingHorizontal: 16, flexDirection: "row" }}>
          <Pressable onPress={() => close()} accessibilityRole="button" accessibilityLabel="Regresar a la vacante" style={({ pressed }) => [styles.back, pressed && { backgroundColor: "rgba(13,13,13,0.75)" }]}>
            <ChevronLeft size={16} color={colors.offWhite} strokeWidth={2.6} />
            <Text style={styles.backText}>Vacante</Text>
          </Pressable>
        </View>

        {/* ── Identity ── */}
        <Animated.View entering={enter()} style={styles.identity}>
          <View style={[styles.logo, { backgroundColor: c.avatar.bg }]}>
            {c.logo ? <Image source={{ uri: c.logo }} contentFit="cover" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : <Text style={[styles.logoText, { color: c.avatar.color }]}>{c.initials}</Text>}
          </View>
          <Text style={styles.name} accessibilityRole="header">{c.name}</Text>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
          {c.verified && <Text style={styles.verified} accessibilityLabel="Empresa verificada">✓ Empresa verificada</Text>}
        </Animated.View>

        {/* ── Numbers ── */}
        <Animated.View entering={enter()} style={styles.grid}>
          <Tile value={c.response} label="tasa de respuesta" lime />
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

        {c.benefits.length > 0 && (
          <Animated.View entering={enter()} style={styles.section}>
            <Text style={styles.label} accessibilityRole="header">Beneficios</Text>
            <Text style={styles.careers}>{c.benefits.join(" · ")}</Text>
          </Animated.View>
        )}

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
                  onPress={() => {
                    const job = findJob(j.id);
                    if (onJobSelect && job) close(() => onJobSelect(job));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${j.title}, ${j.match}% de match`}
                  style={({ pressed }) => [styles.job, pressed && { backgroundColor: colors.cardPressed }]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.jobTitle} numberOfLines={2}>{j.title}</Text>
                    <Text style={styles.jobMeta}>{j.meta}</Text>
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

  identity: { marginTop: 96, alignItems: "center", paddingHorizontal: 24 },
  logo: { width: 92, height: 92, borderRadius: 16, overflow: "hidden", borderWidth: 2.5, borderColor: colors.lime, alignItems: "center", justifyContent: "center" },
  logoText: { fontFamily: fonts.black, fontSize: 30, letterSpacing: -0.6 },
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
