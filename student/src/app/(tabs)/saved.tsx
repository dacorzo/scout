import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { RefreshScroll } from "@/components/RefreshScroll";
import { StudentJobSheet } from "@/components/StudentJobSheet";
import { colors, fonts } from "@/constants/theme";
import { applicationStatus, type AppStatus } from "@/lib/application-status";
import { refreshAll } from "@/lib/auth";
import { findJob, type Job } from "@/lib/jobs";
import { rise, tabIn } from "@/lib/motion";
import { isPriority, savedIds, store, useStudent } from "@/lib/student-store";

const TABS = ["Todas", "Sin solicitud", "Entrevista", "Oferta"] as const;
type Tab = (typeof TABS)[number];

const EMPTY: Record<Tab, string> = {
  Todas: "Desliza vacantes a la derecha para guardarlas.",
  "Sin solicitud": "No tienes vacantes guardadas sin postulación.",
  Entrevista: "Ninguna vacante está en etapa de entrevista.",
  Oferta: "Aún no tienes ofertas. ¡Sigue así!",
};

type Row = { job: Job; priority: boolean; stage: number; status: AppStatus | null };

/** Guardadas — Student: saved vacancies and applications, Super likes first. */
export default function Saved() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  const [tab, setTab] = useState<Tab>("Todas");
  const [openId, setOpenId] = useState<string | null>(null);

  const rows: Row[] = savedIds(student).flatMap((id) => {
    const job = findJob(id);
    const status = applicationStatus(student, id);
    return job ? [{ job, priority: isPriority(student, id), stage: status?.stage ?? 0, status }] : [];
  });
  const filtered = rows.filter((r) =>
    tab === "Sin solicitud"
      ? !r.status
      : tab === "Entrevista"
        ? r.status?.kind === "interview" || r.status?.kind === "booked"
        : tab === "Oferta"
          ? r.status?.kind === "offer" || r.status?.kind === "accepted"
          : true,
  );
  const superLikes = filtered.filter((r) => r.priority);
  const regular = filtered.filter((r) => !r.priority);


  // Nothing saved or applied to at all: the campfire empty state, no tabs
  if (rows.length === 0) return <SavedEmpty topInset={insets.top} />;

  let n = 0; // stagger index across both groups
  return (
    <View style={styles.screen}>
      <Animated.View entering={tabIn(500)}>
        <Text style={[styles.h1, { paddingTop: Math.max(52, insets.top + 12) }]} accessibilityRole="header">Guardadas</Text>
        <View style={styles.tabs} accessibilityRole="tablist">
          {TABS.map((t) => {
            const on = t === tab;
            return (
              <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={styles.tab}>
                <Text style={[styles.tabText, on && { color: colors.offWhite }]}>{t}</Text>
                {on && <View style={styles.underline} />}
              </Pressable>
            );
          })}
        </View>
      </Animated.View>

      <RefreshScroll key={tab} onRefresh={() => refreshAll({ feed: false })} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {filtered.length === 0 ? (
          <Animated.View entering={rise(0, 300)} style={styles.empty}>
            <View style={styles.emptyArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={{ fontSize: 36 }}>🔖</Text></View>
            <Text style={styles.emptyTitle}>Nada aquí todavía</Text>
            <Text style={styles.emptyBody}>{EMPTY[tab]}</Text>
          </Animated.View>
        ) : (
          <>
            {superLikes.length > 0 && (
              <>
                <Animated.View layout={LinearTransition} style={styles.section}>
                  <Text style={styles.sectionLabel}>Super like</Text>
                  <Star size={14} color={colors.placeholder} filled />
                </Animated.View>
                {superLikes.map((r) => <Card key={r.job.id} row={r} index={n++} onOpen={() => setOpenId(r.job.id)} />)}
              </>
            )}
            {regular.length > 0 && (
              <>
                <Animated.View layout={LinearTransition} style={styles.section}>
                  <Text style={styles.sectionLabel}>Guardadas</Text>
                </Animated.View>
                {regular.map((r) => <Card key={r.job.id} row={r} index={n++} onOpen={() => setOpenId(r.job.id)} />)}
              </>
            )}
          </>
        )}
      </RefreshScroll>

      <StudentJobSheet jobId={openId} onClose={() => setOpenId(null)} onOpenJob={setOpenId} closeOnRemove />
    </View>
  );
}

// Unlit campfire, full width (2644×1184 original)
const CAMPFIRE = require("@/assets/images/empty-campfire.jpg");
const CAMPFIRE_RATIO = 1300 / 582;

/** Guardadas — vacía: nothing saved yet. */
function SavedEmpty({ topInset }: { topInset: number }) {
  return (
    <View style={styles.screen}>
      <Animated.View entering={tabIn(500)}>
        <Text style={[styles.h1, { paddingTop: Math.max(52, topInset + 12), paddingBottom: 18 }]} accessibilityRole="header">Guardadas</Text>
        <View style={{ height: 1, backgroundColor: "rgba(245,245,240,0.12)" }} />
      </Animated.View>

      <View style={{ flex: 1, justifyContent: "center", paddingBottom: 24 }}>
        <Animated.View entering={rise(80, 500)}>
          <Image source={CAMPFIRE} contentFit="cover" style={{ width: "100%", aspectRatio: CAMPFIRE_RATIO }} accessibilityLabel="Fogata apagada" />
        </Animated.View>
        <Animated.View entering={rise(200, 450)} style={{ paddingHorizontal: 24, alignItems: "center" }}>
          <Text style={styles.emptyBigTitle}>Nada guardado aún</Text>
          <Text style={styles.emptyBigBody}>Cuando guardes una vacante,{"\n"}aparece aquí.</Text>
          <Pressable
            onPress={() => router.navigate("/discover")}
            accessibilityRole="button"
            style={({ pressed }) => [styles.explore, { backgroundColor: pressed ? colors.limeHover : colors.lime }]}
          >
            <Text style={styles.exploreText}>Explorar vacantes</Text>
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

function Card({ row: { job, priority, stage, status }, index, onOpen }: { row: Row; index: number; onOpen: () => void }) {
  const lime = priority;
  const ink = lime ? colors.ink : colors.offWhite;
  const avatar = job.avatar ?? { bg: colors.cardRaised, color: colors.lime };
  const label = status?.label ?? null;

  return (
    <Animated.View entering={rise(index * 50, 300)} layout={LinearTransition}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${job.title}, ${job.company}. ${label ?? "Sin postular"}${priority ? ". Super like" : ""}`}
        style={({ pressed }) => [styles.card, { backgroundColor: lime ? colors.lime : colors.card }, pressed && { backgroundColor: lime ? colors.limeHover : colors.cardPressed }]}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View style={[styles.avatar, { backgroundColor: avatar.bg }]}>
            <Text style={[styles.avatarText, { color: avatar.color }]}>{job.company[0]}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.title, { color: ink }]} numberOfLines={2}>{job.title}</Text>
            <Text style={[styles.company, { color: lime ? colors.ink : colors.bodyOnForest }]} numberOfLines={1}>{job.company}</Text>
            {(status?.kind === "offer" || status?.kind === "accepted") && (
              <Text style={[styles.flag, { color: lime ? colors.ink : colors.lime }]}>{status.kind === "accepted" ? "Oferta aceptada" : "Oferta recibida"}</Text>
            )}
            <Text style={[styles.industry, { color: lime ? "rgba(13,13,13,0.65)" : colors.placeholder }]} numberOfLines={1}>{job.industry}</Text>
          </View>
          <View style={{ width: 20 }} />{/* the star sits here, outside the card's button */}
        </View>

        <View style={[styles.divider, { backgroundColor: lime ? "rgba(13,13,13,0.15)" : "rgba(245,245,240,0.10)" }]} />

        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ flex: 1, flexDirection: "row", gap: 3 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: 5,
                  borderRadius: 2.5,
                  backgroundColor: i < stage ? (lime ? colors.forest : colors.lime) : lime ? "rgba(13,13,13,0.15)" : "rgba(245,245,240,0.15)",
                }}
              />
            ))}
          </View>
          <Text style={[styles.badge, label ? { fontFamily: fonts.bold, color: lime ? colors.ink : colors.lime } : { fontFamily: fonts.semibold, color: lime ? colors.ink : colors.offWhite }]}>
            {label ?? "Sin postular"}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => store.togglePriority(job.id)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={priority ? "Quitar Super like" : "Marcar como Super like"}
        style={styles.star}
      >
        <Star size={20} color={lime ? colors.ink : colors.placeholder} filled={lime} />
      </Pressable>
    </Animated.View>
  );
}

function Star({ size, color, filled }: { size: number; color: string; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill={filled ? color : "none"} stroke={filled ? "none" : color} strokeWidth={1.5} strokeLinejoin="round">
      <Path d="M10 1l2.63 5.33L18 7.27l-4 3.9.94 5.5L10 14l-4.94 2.67.94-5.5-4-3.9 5.37-.94z" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  h1: { fontFamily: fonts.black, fontSize: 32, lineHeight: 36, letterSpacing: -1.28, color: colors.offWhite, textAlign: "center" },
  tabs: { marginTop: 20, paddingHorizontal: 20, flexDirection: "row", borderBottomWidth: 1, borderColor: "rgba(245,245,240,0.12)" },
  tab: { height: 44, paddingHorizontal: 4, marginRight: 20, justifyContent: "center" },
  tabText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.placeholder },
  underline: { position: "absolute", left: 0, right: 0, bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.lime },

  section: { paddingTop: 20, paddingHorizontal: 20, paddingBottom: 10, flexDirection: "row", alignItems: "center", gap: 8 },
  sectionLabel: { fontFamily: fonts.light, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.placeholder },

  card: { marginHorizontal: 16, marginBottom: 10, borderRadius: 16, padding: 16 },
  star: { position: "absolute", top: 16, right: 32 },
  avatar: { width: 48, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: fonts.black, fontSize: 20 },
  title: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 19 },
  company: { marginTop: 2, fontFamily: fonts.regular, fontSize: 14, lineHeight: 18 },
  flag: { marginTop: 2, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  industry: { marginTop: 1, fontFamily: fonts.light, fontSize: 13, lineHeight: 18 },
  divider: { height: 1, marginVertical: 12 },
  badge: { fontFamily: fonts.regular, fontSize: 12 },

  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 32 },
  emptyBigTitle: { marginTop: 28, fontFamily: fonts.black, fontSize: 36, lineHeight: 40, letterSpacing: -1.44, color: colors.offWhite, textAlign: "center" },
  emptyBigBody: { marginTop: 12, fontFamily: fonts.regular, fontSize: 17, lineHeight: 23, color: colors.textMuted, textAlign: "center" },
  explore: { marginTop: 28, alignSelf: "stretch", height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  exploreText: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  emptyArt: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  emptyTitle: { marginTop: 20, fontFamily: fonts.black, fontSize: 22, letterSpacing: -0.66, color: colors.offWhite },
  emptyBody: { marginTop: 10, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: "center" },
});
