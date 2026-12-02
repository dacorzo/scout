import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { BackArrow, Chips, CompanyRow, Headline, MessageCard, StatusButton, StatusHeader, statusStyles } from "@/components/StatusScreen";
import { colors, fonts } from "@/constants/theme";
import { INTERVIEWS } from "@/lib/interviews";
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
