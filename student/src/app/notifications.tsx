import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChevronLeft } from "@/components/icons";
import { RefreshScroll } from "@/components/RefreshScroll";
import { StudentJobSheet } from "@/components/StudentJobSheet";
import { colors, fonts } from "@/constants/theme";
import { refreshAll } from "@/lib/auth";
import { findJob } from "@/lib/jobs";
import { rise } from "@/lib/motion";
import { DEMO_NOTIFS, PERIODS, unreadCount, type Notif } from "@/lib/notifications";
import { store, useStudent } from "@/lib/student-store";


const TABS = ["Todas", "No leídas"] as const;
type Tab = (typeof TABS)[number];

const YELLOW = "#ffd666"; // interview
const BLUE = "#a9c7ff"; // offer accent (artboard)

/** Notificaciones — Student. Pushed from the bell on Inicio: back arrow, no bottom nav. */
export default function Notifications() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  // Example notifications belong to the demo account; real accounts get theirs from the backend
  const notifs: Notif[] = student.account === "demo" ? DEMO_NOTIFS : student.notifs;
  const [tab, setTab] = useState<Tab>("Todas");
  const [jobId, setJobId] = useState<string | null>(null);

  const isRead = (n: Notif) => student.readNotifs.includes(n.id);
  const unread = unreadCount(notifs, student.readNotifs);
  const filtered = tab === "No leídas" ? notifs.filter((n) => !isRead(n)) : notifs;

  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  const open = (n: Notif) => {
    store.markRead(n.id);
    if (n.type === "entrevista") router.push({ pathname: "/interview", params: { id: n.jobId } });
    else if (n.type === "oferta") router.push({ pathname: "/offer", params: { id: n.jobId } });
    else if ("jobId" in n && n.jobId && findJob(n.jobId)) setJobId(n.jobId);
    else if (n.type === "views") router.navigate("/profile");
    else if (n.type === "para-ti") router.navigate({ pathname: "/discover", params: { career: n.careers.join(",") } });
    else router.navigate("/discover");
  };

  let i = 0; // stagger across groups
  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: Math.max(52, insets.top + 8), paddingHorizontal: 20 }}>
        <View style={styles.topBar}>
          <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel="Regresar">
            <ChevronLeft size={22} color={colors.offWhite} strokeWidth={2.5} />
          </Pressable>
          <Pressable
            onPress={() => store.markRead(...notifs.map((n) => n.id))}
            disabled={unread === 0}
            accessibilityRole="button"
            accessibilityState={{ disabled: unread === 0 }}
            hitSlop={8}
            style={{ opacity: unread === 0 ? 0.4 : 1 }}
          >
            {({ pressed }) => <Text style={[styles.markAll, pressed && { textDecorationLine: "underline" }]}>Marcar todo como leído</Text>}
          </Pressable>
        </View>
        <View style={styles.headingRow}>
          <Text style={styles.h1} accessibilityRole="header">Notificaciones</Text>
          {unread > 0 && <Text style={[styles.h1, { color: colors.lime }]} accessibilityLabel={`${unread} sin leer`}>{unread}</Text>}
        </View>
      </View>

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

      <RefreshScroll key={tab} onRefresh={() => refreshAll({ feed: false })} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 40 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {filtered.length === 0 ? (
          <Animated.View entering={rise(0, 350)} style={styles.empty}>
            <View style={styles.emptyArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={{ fontSize: 32 }}>🔔</Text></View>
            <Text style={styles.emptyTitle}>Todo al día</Text>
            <Text style={styles.emptyBody}>{tab === "No leídas" ? "No tienes notificaciones sin leer." : "No tienes notificaciones todavía."}</Text>
          </Animated.View>
        ) : (
          PERIODS.map(({ key, label }) => {
            const group = filtered.filter((n) => n.period === key);
            if (!group.length) return null;
            return (
              <View key={key}>
                <Text style={styles.period}>{label}</Text>
                {group.map((n) => (
                  <Animated.View key={n.id} entering={rise(i++ * 50, 350)} style={{ marginHorizontal: 16, marginBottom: 10 }}>
                    <NotifCard n={n} unread={!isRead(n)} onPress={() => open(n)} />
                  </Animated.View>
                ))}
              </View>
            );
          })
        )}
      </RefreshScroll>

      <StudentJobSheet jobId={jobId} onClose={() => setJobId(null)} onOpenJob={setJobId} />
    </View>
  );
}

/* ── Cards ──────────────────────────────────────────────────────── */

function NotifCard({ n, unread, onPress }: { n: Notif; unread: boolean; onPress: () => void }) {
  const student = useStudent();
  switch (n.type) {
    case "entrevista":
      return (
        <Card bg={YELLOW} pressedBg="#ffdf85" onPress={onPress} label={`Entrevista. ${n.company} quiere conocerte. ${n.role}, ${n.format}. Elige tu horario antes del ${n.deadline}`} unread={unread}>
          <View style={{ flexDirection: "row", gap: 16 }}>
            <View style={styles.calendar}>
              <Text style={styles.calDay}>{n.dayName}</Text>
              <Text style={styles.calNum}>{n.dayNum}</Text>
              <Text style={styles.calMonth}>{n.month}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={[styles.kicker, { color: colors.ink }]}>Entrevista</Text>
                {unread && <View style={[styles.dot, { backgroundColor: colors.ink, position: "relative", top: 0, right: 0 }]} />}
              </View>
              <Text style={styles.interviewTitle}>{n.title ?? `${n.company} quiere conocerte`}</Text>
              <Text style={styles.interviewMeta}>{n.role} · {n.format}</Text>
              <Text style={styles.interviewCta}>
                {n.title || student.interviews[n.jobId] === "booked" ? "Entrevista agendada · ver detalles" : n.deadline ? `Elige tu horario · antes del ${n.deadline}` : "Elige tu horario"}
              </Text>
            </View>
          </View>
        </Card>
      );

    case "views":
      return (
        <Card bg={colors.lime} pressedBg={colors.limeHover} onPress={onPress} label={`${n.viewCount} empresas vieron tu perfil. ${n.viewDelta}`} unread={unread} padding={{ paddingVertical: 16, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <Text style={styles.viewsNum}>{n.viewCount}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.viewsTitle}>empresas vieron tu perfil</Text>
              <Text style={styles.viewsSub}>{n.viewDelta}</Text>
            </View>
            {unread && <View style={[styles.dot, { backgroundColor: colors.ink, position: "relative", top: 0, right: 0 }]} />}
          </View>
        </Card>
      );

    case "oferta": {
      const job = findJob(n.jobId);
      const avatar = job?.avatar ?? { bg: colors.cardRaised, color: colors.lime };
      return (
        <Card bg={colors.card} pressedBg={colors.cardPressed} onPress={onPress} label={`Oferta. ${n.company} te hizo una oferta. ${n.role}, responde antes del ${n.respDeadline}`} unread={unread} dot>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Avatar letter={n.company[0]} bg={avatar.bg} color={avatar.color} accent={BLUE} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.kicker, { color: BLUE, marginBottom: 4 }]}>Oferta</Text>
              <Text style={[styles.cardTitle, { fontSize: 15 }]}>¡{n.company} te hizo una oferta!</Text>
              <Text style={styles.cardSub}>
                {student.offers[n.jobId] === "accepted"
                  ? `${n.role} · aceptaste la oferta`
                  : student.offers[n.jobId] === "declined"
                    ? `${n.role} · rechazaste la oferta`
                    : n.respDeadline
                      ? `${n.role} · responde antes del ${n.respDeadline}`
                      : `${n.role} · revisa los detalles`}
              </Text>
            </View>
          </View>
        </Card>
      );
    }

    case "invitacion":
      return (
        <Card bg={colors.card} pressedBg={colors.cardPressed} onPress={onPress} label={`${n.text}. Tienes hasta el ${n.dueDate}`} unread={unread} dot padding={{ paddingVertical: 16, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.lime, marginTop: 8 }} />
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.inviteText}>{n.text}</Text>
              <Text style={styles.inviteSub}>
                {student.declined.includes(n.jobId)
                  ? `Rechazaste la invitación · ${n.ago}`
                  : (student.apps[n.jobId]?.stage ?? 0) >= 2
                    ? `Ya enviaste tu postulación · ${n.ago}`
                    : `Tienes hasta el ${n.dueDate} · ${n.ago}`}
              </Text>
            </View>
          </View>
        </Card>
      );

    case "aviso":
      // Same look as the invitation card in the original design
      return (
        <Card bg={colors.card} pressedBg={colors.cardPressed} onPress={onPress} label={`${n.title}. ${n.body}`} unread={unread} dot padding={{ paddingVertical: 16, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.lime, marginTop: 8 }} />
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.inviteText}>{n.title}</Text>
              <Text style={styles.inviteSub}>{[n.body, n.ago].filter(Boolean).join(" · ")}</Text>
            </View>
          </View>
        </Card>
      );

    case "para-ti":
      return (
        <Card bg={colors.card} pressedBg={colors.cardPressed} onPress={onPress} label={`Para ti. ${n.vacantCount} vacantes nuevas en ${n.category}. Match desde ${n.matchFrom}%`} unread={unread} dot>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Avatar letter="S" bg={colors.lime} color={colors.ink} accent={colors.cardRaised} />
            <View style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
              <Text style={[styles.kicker, { color: colors.lime, marginBottom: 4 }]}>Para ti</Text>
              <Text style={[styles.cardTitle, { fontFamily: fonts.regular, fontSize: 16, lineHeight: 21 }]}>{n.vacantCount} vacantes nuevas en {n.category}</Text>
              <Text style={styles.cardSub}>Match desde {n.matchFrom}% · {n.ago}</Text>
            </View>
          </View>
        </Card>
      );
  }
}

function Card({
  bg,
  pressedBg,
  onPress,
  label,
  unread,
  dot,
  padding = { padding: 16 },
  children,
}: {
  bg: string;
  pressedBg: string;
  onPress: () => void;
  label: string;
  unread: boolean;
  dot?: boolean; // lime unread dot in the top-right corner
  padding?: object;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? "Sin leer. " : ""}${label}`}
      style={({ pressed }) => [styles.card, padding, { backgroundColor: pressed ? pressedBg : bg }]}
    >
      {children}
      {dot && unread && <View style={styles.dot} />}
    </Pressable>
  );
}

function Avatar({ letter, bg, color, accent }: { letter: string; bg: string; color: string; accent: string }) {
  return (
    <View style={[styles.avatar, { backgroundColor: bg }]}>
      <Text style={[styles.avatarText, { color }]}>{letter}</Text>
      <View style={[styles.avatarAccent, { backgroundColor: accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  markAll: { fontFamily: fonts.semibold, fontSize: 14, color: colors.lime },
  headingRow: { marginTop: 18, flexDirection: "row", alignItems: "baseline", gap: 12 },
  h1: { fontFamily: fonts.black, fontSize: 32, lineHeight: 38, letterSpacing: -1.28, color: colors.offWhite },

  tabs: { marginTop: 16, marginHorizontal: 20, flexDirection: "row", borderBottomWidth: 1, borderColor: "rgba(245,245,240,0.12)" },
  tab: { height: 44, paddingHorizontal: 4, marginRight: 20, justifyContent: "center" },
  tabText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.placeholder },
  underline: { position: "absolute", left: 0, right: 0, bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.lime },

  period: { paddingTop: 22, paddingHorizontal: 20, paddingBottom: 10, fontFamily: fonts.light, fontSize: 12, letterSpacing: 2.2, textTransform: "uppercase", color: colors.textMuted },

  card: { borderRadius: 16 },
  dot: { position: "absolute", top: 16, right: 16, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.lime },
  kicker: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase" },

  calendar: { width: 62, alignSelf: "stretch", minHeight: 104, borderRadius: 10, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" },
  calDay: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: YELLOW },
  calNum: { fontFamily: fonts.black, fontSize: 30, lineHeight: 32, letterSpacing: -1.2, color: YELLOW },
  calMonth: { fontFamily: fonts.regular, fontSize: 12, color: YELLOW },
  interviewTitle: { marginTop: 6, fontFamily: fonts.black, fontSize: 18, lineHeight: 20, letterSpacing: -0.54, color: colors.ink },
  interviewMeta: { marginTop: 8, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: "rgba(13,13,13,0.8)" },
  interviewCta: { marginTop: 6, fontFamily: fonts.bold, fontSize: 12, color: colors.ink },

  viewsNum: { fontFamily: fonts.black, fontSize: 52, lineHeight: 56, letterSpacing: -2.6, color: colors.ink },
  viewsTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  viewsSub: { marginTop: 4, fontFamily: fonts.regular, fontSize: 13, color: "rgba(13,13,13,0.75)" },

  avatar: { width: 48, height: 48, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: fonts.black, fontSize: 20 },
  avatarAccent: { position: "absolute", right: -3, bottom: -3, width: 14, height: 14, borderRadius: 4 },
  cardTitle: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 21, color: colors.offWhite },
  cardSub: { marginTop: 3, fontFamily: fonts.light, fontSize: 12, color: colors.textMuted },
  inviteText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.offWhite },
  inviteSub: { marginTop: 4, fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },

  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 32 },
  emptyArt: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  emptyTitle: { marginTop: 20, fontFamily: fonts.black, fontSize: 22, letterSpacing: -0.66, color: colors.offWhite },
  emptyBody: { marginTop: 10, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: "center" },
});
