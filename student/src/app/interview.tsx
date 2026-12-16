import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { showAlert } from "@/lib/alert";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { BackArrow, Chips, CompanyRow, Headline, MessageCard, StatusButton, StatusHeader, statusStyles } from "@/components/StatusScreen";
import { colors, fonts } from "@/constants/theme";
import { CompanySheet } from "@/components/CompanySheet";
import { StudentJobSheet } from "@/components/StudentJobSheet";
import { errorMessage } from "@/lib/api";
import { refreshAll } from "@/lib/auth";
import { INTERVIEWS } from "@/lib/interviews";
import { bookInterview, fetchInterview, type LiveInterview } from "@/lib/live";
import { findJob } from "@/lib/jobs";
import { pop, rise } from "@/lib/motion";
import { store, useStudent } from "@/lib/student-store";

const YELLOW = "#ffd666"; // interview

/**
 * Entrevista — a company moved the student to the interview stage. Opened from the
 * interview notification or Inicio (`/interview?id=v4`). No bottom nav: back arrow.
 * pending → "Elegir horario" opens the company's calendar → waiting → "Ya agendé" → booked.
 */
export default function InterviewScreen() {
  const student = useStudent();
  // Real accounts: the interview the company set up in the backend
  return student.account === "live" ? <LiveInterviewScreen /> : <DemoInterviewScreen />;
}

function DemoInterviewScreen() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const job = id ? findJob(id) : undefined;
  const interview = id ? INTERVIEWS[id] : undefined;
  const status = (id && student.interviews[id]) || "pending";
  const firstName = student.profile.name.trim().split(/\s+/)[0] ?? "";

  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));
  const home = () => router.navigate("/home");

  if (!job || !interview) {
    return (
      <View style={[statusStyles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        <Headline title="Esta entrevista ya no está disponible" sub="" />
      </View>
    );
  }

  const openCalendar = async () => {
    store.setInterview(job.id, "waiting");
    // In-app browser; the student comes back here to confirm
    await WebBrowser.openBrowserAsync(interview.bookingUrl).catch(() => null);
  };

  const booked = status === "booked";

  return (
    <View style={statusStyles.screen}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24, paddingBottom: Math.max(32, insets.bottom + 12) }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={rise(0, 450)}>
          <StatusHeader onBack={back} label="Entrevista" bg={YELLOW} color={colors.ink} />
          <CompanyRow company={job.company} role={job.title} bg={YELLOW} color={colors.forest} />
          <Headline
            title={booked ? "Entrevista agendada" : "¡Quieren conocerte!"}
            sub={booked ? "Revisa tu correo para la liga de la videollamada." : `${job.company} te pasó a entrevista. Agenda tu horario en su calendario.`}
          />
          <MessageCard
            message={interview.message(firstName)}
            footer={<Chips items={[`⏱ ${interview.duration}`, `📹 ${interview.platform}`, `Agenda antes del ${interview.deadline}`]} />}
          />

          {booked && (
            <Animated.View entering={pop(0, 600)} style={styles.booked} accessibilityRole="alert">
              <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={colors.forest} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M5 12l5 5 9-10" />
              </Svg>
              <Text style={styles.bookedText}>
                <Text style={{ fontFamily: fonts.bold }}>Le avisamos a {job.company}.</Text> Te llegará la invitación de calendario a tu correo.
              </Text>
            </Animated.View>
          )}

          <Text style={styles.prepLabel}>Para prepararte</Text>
          <View style={{ marginTop: 10, gap: 2 }}>
            {interview.tips.map((t) => (
              <View key={t} style={{ flexDirection: "row", gap: 10, paddingLeft: 4 }}>
                <Text style={styles.tip}>•</Text>
                <Text style={[styles.tip, { flex: 1 }]}>{t}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <View style={{ flex: 1, minHeight: 28 }} />

        <Animated.View entering={rise(150, 450)} style={{ gap: 10 }}>
          {status === "pending" && (
            <>
              <StatusButton lime external label="Elegir horario" onPress={openCalendar} />
              <Text style={statusStyles.note}>Se abre la agenda de la empresa en el navegador</Text>
            </>
          )}
          {status === "waiting" && (
            <>
              <StatusButton lime label="Ya agendé mi entrevista" onPress={() => store.setInterview(job.id, "booked")} />
              <Pressable onPress={openCalendar} accessibilityRole="button" hitSlop={6} style={{ alignSelf: "center", paddingVertical: 2 }}>
                {({ pressed }) => <Text style={[statusStyles.note, { color: colors.lime, textDecorationLine: pressed ? "underline" : "none" }]}>Volver a abrir la agenda</Text>}
              </Pressable>
            </>
          )}
          <StatusButton label="Volver al inicio" onPress={home} />
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  booked: { marginTop: 14, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 20, backgroundColor: colors.lime, flexDirection: "row", alignItems: "center", gap: 12 },
  bookedText: { flex: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.ink },
  prepLabel: { marginTop: 22, fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.8, textTransform: "uppercase", color: colors.textMuted },
  tip: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 24, color: colors.bodyOnForest },
});

const TIPS = ["Repasa la vacante y lo que hace la empresa", "Prepara un ejemplo de algo que hayas hecho y te enorgullezca", "Ten lista una pregunta para el equipo", "Conéctate 5 min antes"];

function LiveInterviewScreen() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const pid = id ? student.pids[id] : undefined;
  const firstName = student.profile.name.trim().split(/\s+/)[0] ?? "";
  const [iv, setIv] = useState<LiveInterview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState(false); // opened the company's calendar
  const [busy, setBusy] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [openJob, setOpenJob] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!pid) return;
    fetchInterview(pid)
      .then((x) => {
        setIv(x);
        if (id && x.state === "booked") store.setInterview(id, "booked");
      })
      .catch((e) => setError(errorMessage(e)));
  }, [pid, id]);
  useEffect(load, [load]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));
  const home = () => router.navigate("/home");

  if (!pid || error || !iv || iv.state === "none") {
    return (
      <View style={[statusStyles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        {pid && !error && !iv ? (
          <ActivityIndicator color={colors.lime} style={{ marginTop: 80 }} accessibilityLabel="Cargando tu entrevista" />
        ) : (
          <Headline title="Esta entrevista ya no está disponible" sub={error ?? ""} />
        )}
      </View>
    );
  }

  const booked = iv.state === "booked" || iv.state === "done";
  const openCalendar = async () => {
    if (!iv.bookingUrl) return;
    setOpened(true);
    await WebBrowser.openBrowserAsync(iv.bookingUrl).catch(() => null);
  };
  // "Ya agendé": tells the company right away; it sees the time in its calendar and confirms it here
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await bookInterview(iv.pid);
      if (id) store.setInterview(id, "booked");
      load();
      void refreshAll({ feed: false });
    } catch (e) {
      showAlert("No pudimos guardar tu horario", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const chips = [iv.duration && `⏱ ${iv.duration}`, iv.platform && `📹 ${iv.platform}`, iv.when && `🗓 ${iv.when}`].filter((x): x is string => !!x);

  return (
    <View style={statusStyles.screen}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24, paddingBottom: Math.max(32, insets.bottom + 12) }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={rise(0, 450)}>
          <StatusHeader onBack={back} label="Entrevista" bg={YELLOW} color={colors.ink} />
          <CompanyRow company={iv.company} role={iv.role} bg={YELLOW} color={colors.forest} logo={iv.logo} onPress={() => setCompanyOpen(true)} />
          <Headline
            title={iv.state === "done" ? "Entrevista realizada" : booked ? "Entrevista agendada" : iv.told ? "¡Listo, ya agendaste!" : "¡Quieren conocerte!"}
            sub={
              iv.state === "done"
                ? `${iv.company} te avisará los siguientes pasos.`
                : booked
                  ? `Es el ${iv.when}.${iv.callUrl ? " Aquí abajo tienes la liga de la videollamada." : " Revisa tu correo para los detalles."}`
                  : iv.told
                    ? `Le avisamos a ${iv.company}. Aquí verás la hora en cuanto la confirme.`
                    : iv.bookingUrl
                    ? `${iv.company} te pasó a entrevista. Agenda tu horario en su calendario.`
                    : `${iv.company} te pasó a entrevista. Te contactarán para acordar la hora.`
            }
          />
          <MessageCard
            message={iv.message ?? `¡Hola${firstName ? `, ${firstName}` : ""}! En ${iv.company} nos gustó tu perfil para ${iv.role}. ${booked ? "Nos vemos en la entrevista." : "Elige el horario que mejor te quede."}`}
            footer={chips.length ? <Chips items={chips} /> : undefined}
          />

          {booked && iv.state === "booked" && (
            <Animated.View entering={pop(0, 600)} style={styles.booked} accessibilityRole="alert">
              <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={colors.forest} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M5 12l5 5 9-10" />
              </Svg>
              <Text style={styles.bookedText}>
                <Text style={{ fontFamily: fonts.bold }}>{iv.company} ya sabe tu horario.</Text> {iv.when}
              </Text>
            </Animated.View>
          )}

          <Text style={styles.prepLabel}>Para prepararte</Text>
          <View style={{ marginTop: 10, gap: 2 }}>
            {(iv.tips.length ? iv.tips : TIPS).map((t) => (
              <View key={t} style={{ flexDirection: "row", gap: 10, paddingLeft: 4 }}>
                <Text style={styles.tip}>•</Text>
                <Text style={[styles.tip, { flex: 1 }]}>{t}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <View style={{ flex: 1, minHeight: 28 }} />

        <Animated.View entering={rise(150, 450)} style={{ gap: 10 }}>
          {booked && iv.callUrl && iv.state === "booked" && <StatusButton lime external label="Entrar a la videollamada" onPress={() => Linking.openURL(iv.callUrl!)} />}
          {!booked && !iv.told && iv.bookingUrl && !opened && (
            <>
              <StatusButton lime external label="Elegir horario" onPress={openCalendar} />
              <Text style={statusStyles.note}>Se abre la agenda de la empresa en el navegador</Text>
            </>
          )}
          {!booked && !iv.told && (opened || !iv.bookingUrl) && (
            <>
              <StatusButton lime label={busy ? "Avisando…" : "Ya agendé mi entrevista"} onPress={confirm} />
              {iv.bookingUrl && (
                <Pressable onPress={openCalendar} accessibilityRole="button" hitSlop={6} style={{ alignSelf: "center", paddingVertical: 2 }}>
                  {({ pressed }) => <Text style={[statusStyles.note, { color: colors.lime, textDecorationLine: pressed ? "underline" : "none" }]}>Volver a abrir la agenda</Text>}
                </Pressable>
              )}
            </>
          )}
          <StatusButton label="Volver al inicio" onPress={home} />
        </Animated.View>
      </ScrollView>

      {companyOpen && (
        <CompanySheet
          company={iv.company}
          companyId={iv.companyId}
          standalone
          onClose={() => setCompanyOpen(false)}
          onJobSelect={(j) => {
            setCompanyOpen(false);
            setOpenJob(j.id);
          }}
        />
      )}
      <StudentJobSheet jobId={openJob} onClose={() => setOpenJob(null)} onOpenJob={setOpenJob} />
    </View>
  );
}
