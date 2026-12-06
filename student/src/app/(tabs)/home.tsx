import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ArrowRight, Bell, Briefcase, Close, Sparkles } from "@/components/icons";
import { MatchRing } from "@/components/MatchRing";
import { RefreshScroll } from "@/components/RefreshScroll";
import { StudentJobSheet } from "@/components/StudentJobSheet";
import { colors, fonts } from "@/constants/theme";
import { applications, isActive, statusScreen, type AppStatus } from "@/lib/application-status";
import { refreshAll } from "@/lib/auth";
import { DEMO_HOME, EMPTY_HOME, type HomeData, type HomeInvitation } from "@/lib/home-data";
import { INTERVIEWS } from "@/lib/interviews";
import { JOBS, findJob, type Job } from "@/lib/jobs";
import { tabIn } from "@/lib/motion";
import { DEMO_NOTIFS, unreadCount } from "@/lib/notifications";
import { profileCompletion } from "@/lib/profile-data";
import { savedIds, store, useStudent } from "@/lib/student-store";

/** letter-spacing in em → React Native points */
const em = (v: number, size: number) => v * size;

/** Inicio — Student */
export default function Home() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  const demo = student.account === "demo";
  // Demo numbers for Ana; real accounts read their profile views from the backend
  // Real accounts: the invitation banner is the next invitation that's still waiting
  const pending = Object.entries(student.invites)
    .filter(([id]) => !student.declined.includes(id) && (student.apps[id]?.stage ?? 1) < 2)
    .sort(([, a], [, b]) => (a.until ?? "9999").localeCompare(b.until ?? "9999"));
  const inviteJob = pending.length ? findJob(pending[0][0]) : undefined;
  const data: HomeData = demo
    ? DEMO_HOME
    : {
        ...EMPTY_HOME,
        views: viewsOf(student.views),
        invitation: inviteJob ? { jobId: inviteJob.id, title: inviteJob.title, company: inviteJob.company, deadline: pending[0][1].deadline ? `Hasta el ${pending[0][1].deadline}` : "Te invitaron" } : null,
      };
  const [openJob, setOpenJob] = useState<string | null>(null);

  // Applications, interviews and matches come from the student's real activity
  const apps = applications(student);
  const active = apps.filter(isActive);
  const interviews = active.filter((a) => a.kind === "interview" || a.kind === "booked");
  const toBook = interviews.filter((a) => a.kind === "interview" && (INTERVIEWS[a.jobId] || student.pids[a.jobId])).length;
  const handled = new Set([...savedIds(student), ...student.declined, ...student.closed]);
  const matches = (student.account === "live" ? (student.feed ?? []) : JOBS).filter((j) => !handled.has(j.id)).sort((a, b) => b.match - a.match).slice(0, 2);

  // An application opens its status page when it has one; otherwise the vacancy detail
  const openApplication = (a: AppStatus) => {
    // In the interview stage, the job card first ("Ver entrevista" there opens the scheduling screen)
    if (a.kind === "interview" || a.kind === "booked") return setOpenJob(a.jobId);
    const screen = statusScreen(a, student);
    if (screen) router.push(screen);
    else setOpenJob(a.jobId);
  };
  const unread = unreadCount(demo ? DEMO_NOTIFS : student.notifs, student.readNotifs);
  // Real completion of the student's profile; the card goes away at 100% or once closed
  const completion = profileCompletion(student.profile, student.photo, student.cover);
  const showCompletion = completion.pct < 100 && !student.completionCardClosed;
  const firstName = student.profile.name.trim().split(/\s+/)[0] || null;

  return (
    <View style={styles.screen}>
      <Animated.View entering={tabIn(500)} style={[styles.header, { paddingTop: Math.max(58, insets.top + 12) }]} accessibilityRole="header">
        <Pressable onPress={() => router.navigate("/profile")} accessibilityRole="button" accessibilityLabel="Ver mi perfil" style={({ pressed }) => [styles.avatar, pressed && { opacity: 0.7 }]}>
          <Text style={styles.avatarText}>{firstName ? firstName[0] : "?"}</Text>
        </Pressable>
        <Text style={styles.hello} numberOfLines={1} accessibilityLabel={firstName ? `Hola, ${firstName}` : "Hola"}>{firstName ? `Hola, ${firstName}` : "Hola 👋"}</Text>
        <Pressable
          onPress={() => router.push("/notifications")}
          accessibilityRole="button"
          accessibilityLabel={unread ? `Notificaciones, ${unread} nuevas` : "Notificaciones, sin notificaciones"}
          style={styles.bell}
        >
          {({ pressed }) => (
            <>
              <Bell size={22} color={pressed ? colors.lime : colors.offWhite} />
              {unread > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unread}</Text>
                </View>
              )}
            </>
          )}
        </Pressable>
      </Animated.View>

      <Animated.View entering={tabIn(550, 80)} style={{ flex: 1 }}>
        <RefreshScroll onRefresh={() => refreshAll()} style={{ flex: 1 }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {showCompletion && <ProfileCard pct={completion.pct} hint={completion.hint} />}
          {data.invitation && <InvitationBanner {...data.invitation} />}
          <Stats data={data} applicationCount={active.length} interviews={interviews.length} toBook={toBook} />

          <View style={{ gap: 12 }}>
            <SectionHeader title="Postulaciones" link={apps.length ? "Ver todas" : undefined} onLink={() => router.navigate("/saved")} />
            {apps.length ? (
              <View style={{ gap: 10 }}>
                {apps.slice(0, 3).map((a) => <ApplicationCard key={a.jobId} app={a} onPress={() => openApplication(a)} />)}
              </View>
            ) : (
              <Empty icon={<Briefcase size={48} color={colors.emptyIcon} />} title="Aún no tienes postulaciones" sub="Descubre vacantes y empieza a postularte" />
            )}
          </View>

          <View style={{ gap: 12 }}>
            <SectionHeader title="Vacantes para ti" />
            {matches.length ? (
              <View style={{ flexDirection: "row", gap: 12 }}>
                {matches.map((m) => <MatchCard key={m.id} job={m} onPress={() => setOpenJob(m.id)} />)}
              </View>
            ) : (
              <Empty icon={<Sparkles size={48} color={colors.emptyIcon} />} title="Tu feed está listo" sub="Completa tu perfil para ver vacantes personalizadas" />
            )}
          </View>

          <Pressable onPress={() => router.navigate("/discover")} accessibilityRole="button" style={({ pressed }) => [styles.discover, pressed && { backgroundColor: "rgba(245,245,240,0.06)" }]}>
            <Text style={styles.discoverText}>Ir a descubrir vacantes</Text>
          </Pressable>
        </RefreshScroll>
      </Animated.View>

      <StudentJobSheet jobId={openJob} onClose={() => setOpenJob(null)} onOpenJob={setOpenJob} />
    </View>
  );
}

/* ── Profile completion ─────────────────────────────────────────── */

function ProfileCard({ pct, hint }: { pct: number; hint: string }) {
  const full = Math.floor(pct / 10);
  const partial = pct % 10 !== 0;
  return (
    <View style={styles.profile}>
      <Pressable
        onPress={store.closeCompletionCard}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Ocultar nivel de perfil"
        style={({ pressed }) => [styles.closeCard, pressed && { opacity: 0.5 }]}
      >
        <Close size={16} color="rgba(13,13,13,0.55)" strokeWidth={2.4} />
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <View>
          <Text style={styles.profileLabel}>Nivel de perfil</Text>
          <Text style={styles.profilePct}>{pct}%</Text>
        </View>
        <Pressable
          onPress={() => router.navigate({ pathname: "/profile", params: { edit: "1" } })}
          accessibilityRole="button"
          accessibilityHint="Abre Editar perfil"
          style={({ pressed }) => [styles.complete, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.completeText}>Completar</Text>
          <ArrowRight size={16} color={colors.lime} strokeWidth={2.2} />
        </Pressable>
      </View>
      <View
        style={{ flexDirection: "row", gap: 4 }}
        accessibilityRole="progressbar"
        accessibilityLabel="Nivel de perfil"
        accessibilityValue={{ min: 0, max: 100, now: pct }}
      >
        {Array.from({ length: 10 }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 10,
              borderRadius: 3,
              backgroundColor: i < full ? colors.forest : i === full && partial ? colors.partial : "rgba(13,13,13,0.15)",
            }}
          />
        ))}
      </View>
      <Text style={styles.profileHint}>{pct === 0 ? "Completa tu perfil para que las empresas te encuentren." : hint}</Text>
    </View>
  );
}

/* ── Invitation to apply ────────────────────────────────────────── */

function InvitationBanner({ jobId, title, company, deadline }: HomeInvitation) {
  return (
    <View style={styles.invite}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.cardTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.cardSub} numberOfLines={1}>
          {company} · <Text style={{ color: colors.lime }}>{deadline}</Text>
        </Text>
      </View>
      <Pressable onPress={() => router.push({ pathname: "/apply", params: { id: jobId } })} accessibilityRole="button" style={({ pressed }) => [styles.inviteCta, { backgroundColor: pressed ? colors.limeHover : colors.lime }]}>
        <Text style={styles.inviteCtaText}>Completar</Text>
      </Pressable>
    </View>
  );
}

/** Real profile views: the bars are each day's share of the busiest day; today is the last bar */
function viewsOf(days: number[] | null): HomeData["views"] {
  const d = days ?? [0, 0, 0, 0, 0, 0, 0];
  const top = Math.max(...d);
  return { total: d.reduce((a, b) => a + b, 0), byDay: d.map((v) => (top ? (v ? Math.max(8, Math.round((v / top) * 100)) : 4) : 0)), today: d.length - 1 };
}

/* ── Stats ──────────────────────────────────────────────────────── */

const ROW = 112;

function Stats({ data, applicationCount, interviews, toBook }: { data: HomeData; applicationCount: number; interviews: number; toBook: number }) {
  const empty = data.views.total === 0;
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      <View style={[styles.views, { minHeight: ROW * 2 + 12 }]}>
        <View>
          <Text style={styles.statLabelDark}>Vistas al perfil</Text>
          <Text style={styles.viewsNum}>{data.views.total}</Text>
          <Text style={styles.viewsSub}>Esta semana</Text>
        </View>
        <View style={styles.chart} accessibilityRole="image" accessibilityLabel="Vistas por día de la semana">
          {data.views.byDay.map((v, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                borderRadius: 4,
                height: `${empty ? 15 : v}%`,
                backgroundColor: empty ? "rgba(171,235,104,0.25)" : i === data.views.today ? colors.forest : colors.lime,
              }}
            />
          ))}
        </View>
      </View>

      <View style={{ flex: 1, gap: 12 }}>
        <View style={[styles.stat, { backgroundColor: colors.card }]}>
          <Text style={styles.statLabel}>Postulaciones</Text>
          <Text style={[styles.statNum, { color: colors.offWhite }]}>{applicationCount}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: colors.cardRaised }]}>
          <Text style={styles.statLabel}>Entrevistas</Text>
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
            <Text style={[styles.statNum, { color: colors.lime }]}>{interviews}</Text>
            {toBook > 0 && <Text style={styles.statSub}>{toBook} por agendar</Text>}
          </View>
        </View>
      </View>
    </View>
  );
}

/* ── Sections ───────────────────────────────────────────────────── */

function SectionHeader({ title, link, onLink }: { title: string; link?: string; onLink?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
      <Text style={styles.h2} accessibilityRole="header">{title}</Text>
      {link && (
        <Pressable onPress={onLink} accessibilityRole="link" hitSlop={8}>
          {({ pressed }) => <Text style={[styles.link, pressed && { textDecorationLine: "underline" }]}>{link}</Text>}
        </Pressable>
      )}
    </View>
  );
}

function ApplicationCard({ app: { jobId, label: status, color, stage }, onPress }: { app: AppStatus; onPress: () => void }) {
  const job = findJob(jobId);
  const title = job?.title ?? "";
  const company = job?.company ?? "";
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.app, pressed && { backgroundColor: colors.cardPressed }]}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.cardSub} numberOfLines={1}>{company}</Text>
        </View>
        <View style={[styles.status, { backgroundColor: color }]}>
          <Text style={styles.statusText}>{status}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 4 }} accessibilityRole="image" accessibilityLabel={`Etapa ${stage} de 4: ${status}`}>
        {[1, 2, 3, 4].map((s) => (
          <View key={s} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: s <= stage ? color : colors.track }} />
        ))}
      </View>
    </Pressable>
  );
}

function MatchCard({ job: { title, company, match }, onPress }: { job: Job; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${company}, ${match}% de match`} style={({ pressed }) => [styles.match, pressed && { backgroundColor: colors.cardPressed }]}>
      <MatchRing match={match} />
      <View style={{ gap: 4 }}>
        <Text style={styles.matchTitle}>{title}</Text>
        <Text style={styles.cardSub}>{company}</Text>
      </View>
    </Pressable>
  );
}

function Empty({ icon, title, sub }: { icon: ReactNode; title: string; sub: string }) {
  return (
    <View style={{ paddingVertical: 32, alignItems: "center" }}>
      {icon}
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySub}>{sub}</Text>
    </View>
  );
}

/* ── Styles ─────────────────────────────────────────────────────── */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },

  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingBottom: 18, backgroundColor: colors.forest },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.lime, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: fonts.bold, fontSize: 16, color: colors.lime },
  hello: { flex: 1, fontFamily: fonts.black, fontSize: 24, lineHeight: 30, letterSpacing: em(-0.03, 24), color: colors.offWhite },
  bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: 2, right: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.lime, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, color: colors.ink },

  scroll: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 30, gap: 24 },

  profile: { padding: 20, borderRadius: 20, backgroundColor: colors.lime, gap: 16 },
  closeCard: { position: "absolute", top: 14, right: 14, zIndex: 1 },
  profileLabel: { fontFamily: fonts.semibold, fontSize: 13, letterSpacing: em(0.02, 13), color: colors.ink },
  profilePct: { fontFamily: fonts.black, fontSize: 56, lineHeight: 54, letterSpacing: em(-0.05, 56), color: colors.ink, marginTop: 2 },
  complete: { height: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.forest, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  completeText: { fontFamily: fonts.bold, fontSize: 14, color: colors.lime },
  profileHint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.ink },

  invite: { paddingVertical: 16, paddingHorizontal: 18, borderWidth: 1, borderColor: colors.lime, borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 14 },
  inviteCta: { height: 36, paddingHorizontal: 14, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  inviteCtaText: { fontFamily: fonts.bold, fontSize: 13, color: colors.ink },

  views: { flex: 1, borderRadius: 20, backgroundColor: colors.offWhite, padding: 18, justifyContent: "space-between" },
  statLabelDark: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.ink },
  viewsNum: { fontFamily: fonts.black, fontSize: 44, lineHeight: 46, letterSpacing: em(-0.04, 44), color: colors.ink },
  viewsSub: { fontFamily: fonts.light, fontSize: 12, lineHeight: 16, color: colors.track },
  chart: { height: 72, flexDirection: "row", alignItems: "flex-end", gap: 5 },
  stat: { flex: 1, minHeight: ROW, borderRadius: 20, padding: 16, justifyContent: "space-between" },
  statLabel: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.bodyOnForest },
  statNum: { fontFamily: fonts.black, fontSize: 40, lineHeight: 42, letterSpacing: em(-0.04, 40) },
  statSub: { fontFamily: fonts.light, fontSize: 12, lineHeight: 16, color: colors.bodyOnForest, paddingBottom: 4 },

  h2: { fontFamily: fonts.black, fontSize: 22, lineHeight: 24, letterSpacing: em(-0.02, 22), color: colors.offWhite },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.lime },

  app: { padding: 16, borderRadius: 16, backgroundColor: colors.card, gap: 12 },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.offWhite },
  cardSub: { fontFamily: fonts.light, fontSize: 13, lineHeight: 18, color: colors.bodyOnForest },
  status: { height: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: "center" },
  statusText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 24, color: colors.ink },

  match: { flex: 1, padding: 16, borderRadius: 20, backgroundColor: colors.card, gap: 14 },
  matchTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.offWhite },

  emptyTitle: { marginTop: 12, fontFamily: fonts.semibold, fontSize: 15, color: colors.textMuted, textAlign: "center" },
  emptySub: { marginTop: 4, fontFamily: fonts.light, fontSize: 13, lineHeight: 18, color: colors.emptyIcon, textAlign: "center" },

  discover: { height: 52, borderWidth: 1.5, borderColor: colors.offWhite, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  discoverText: { fontFamily: fonts.bold, fontSize: 16, color: colors.offWhite },
});
