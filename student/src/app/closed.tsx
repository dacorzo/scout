import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackArrow, CompanyRow, Headline, MessageCard, StatusButton, StatusHeader, statusStyles } from "@/components/StatusScreen";
import { colors, fonts } from "@/constants/theme";
import { CompanySheet } from "@/components/CompanySheet";
import { StudentJobSheet } from "@/components/StudentJobSheet";
import { errorMessage } from "@/lib/api";
import { CLOSURES } from "@/lib/closures";
import { fetchClosure, type ClosedReason, type LiveClosure } from "@/lib/live";
import { findJob } from "@/lib/jobs";
import { rise } from "@/lib/motion";
import { useStudent } from "@/lib/student-store";

/**
 * Postulación cerrada — the company went with other candidates. Opened from the "Cerrada"
 * application on Inicio (`/closed?id=v5`). Kind tone, the recruiter's note and a tip to improve.
 */
export default function ClosedScreen() {
  const student = useStudent();
  // Real accounts: the closure and the company's message come from the backend
  return student.account === "live" ? <LiveClosedScreen /> : <DemoClosedScreen />;
}

/** Headline per reason: a no, the vacancy closed, the company didn't answer in 30 days, or the student withdrew */
const COPY: Record<ClosedReason, { title: string; sub: (company: string) => string; fallback: string }> = {
  rejected: {
    title: "Esta vez no se dio",
    sub: (c) => `${c} decidió seguir con otros candidatos. Es parte del proceso y no define tu valor.`,
    fallback: "Gracias por tu interés. Esta vez decidimos seguir con otros perfiles.",
  },
  vacancy: {
    title: "La vacante se cerró",
    sub: (c) => `${c} cerró esta vacante. No tiene que ver contigo ni con tu perfil.`,
    fallback: "Cerramos esta vacante. ¡Gracias por tu tiempo!",
  },
  no_answer: {
    title: "Cerramos tu postulación",
    sub: (c) => `${c} no respondió en 30 días, así que la cerramos para que no te quedes esperando.`,
    fallback: "La empresa no respondió a tiempo.",
  },
  withdrew: {
    title: "Te retiraste",
    sub: (c) => `Retiraste tu postulación a ${c}. Puedes seguir buscando en Descubrir.`,
    fallback: "",
  },
};

function LiveClosedScreen() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const pid = id ? student.pids[id] : undefined;
  const [c, setC] = useState<LiveClosure | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [openJob, setOpenJob] = useState<string | null>(null);

  useEffect(() => {
    if (!pid) return;
    fetchClosure(pid).then(setC).catch((e) => setError(errorMessage(e)));
  }, [pid]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  if (!pid || error || !c) {
    return (
      <View style={[statusStyles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        {!pid || error ? (
          <Headline title="Esta postulación ya no está disponible" sub={error ?? ""} />
        ) : (
          <ActivityIndicator color={colors.lime} style={{ marginTop: 80 }} accessibilityLabel="Cargando tu postulación" />
        )}
      </View>
    );
  }

  const copy = COPY[c.reason];
  const message = c.message ?? copy.fallback;
  return (
    <View style={statusStyles.screen}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24, paddingBottom: Math.max(32, insets.bottom + 12) }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={rise(0, 450)}>
          <StatusHeader onBack={back} label="Cerrada" bg="rgba(245,245,240,0.08)" color={colors.textMuted} />
          <CompanyRow company={c.company} role={c.role} bg={colors.cardRaised} color={colors.lime} logo={c.logo} onPress={() => setCompanyOpen(true)} />
          <Headline title={copy.title} sub={copy.sub(c.company)} />
          {!!message && (
            <MessageCard
              message={message}
              footer={<Text style={styles.signature}>{c.reason === "no_answer" ? "Scout" : c.company}{c.date ? ` · ${c.date}` : ""}</Text>}
            />
          )}
        </Animated.View>

        <View style={{ flex: 1, minHeight: 28 }} />

        <Animated.View entering={rise(150, 450)} style={{ gap: 10 }}>
          <StatusButton lime label="Seguir buscando" onPress={() => router.navigate("/discover")} />
          <StatusButton label="Volver al inicio" onPress={() => router.navigate("/home")} />
        </Animated.View>
      </ScrollView>

      {companyOpen && (
        <CompanySheet
          company={c.company}
          companyId={c.companyId}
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

function DemoClosedScreen() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const job = id ? findJob(id) : undefined;
  const closure = id ? CLOSURES[id] : undefined;
  const firstName = student.profile.name.trim().split(/\s+/)[0] ?? "";

  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  if (!job || !closure) {
    return (
      <View style={[statusStyles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        <Headline title="Esta postulación ya no está disponible" sub="" />
      </View>
    );
  }

  const avatar = job.avatar ?? { bg: colors.cardRaised, color: colors.lime };

  return (
    <View style={statusStyles.screen}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24, paddingBottom: Math.max(32, insets.bottom + 12) }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={rise(0, 450)}>
          <StatusHeader onBack={back} label="Cerrada" bg="rgba(245,245,240,0.08)" color={colors.textMuted} />
          <CompanyRow company={job.company} role={job.title} bg={avatar.bg} color={avatar.color} />
          <Headline title="Esta vez no se dio" sub={`${job.company} decidió seguir con otros candidatos. Es parte del proceso y no define tu valor.`} />
          <MessageCard message={closure.message(firstName)} footer={<Text style={styles.signature}>{closure.from} · {closure.date}</Text>} />

          <View style={styles.tip}>
            <Text style={styles.tipIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">💡</Text>
            <Text style={styles.tipText}>
              <Text style={{ fontFamily: fonts.bold, color: colors.offWhite }}>Tip:</Text> {closure.tip}
            </Text>
          </View>
        </Animated.View>

        <View style={{ flex: 1, minHeight: 28 }} />

        <Animated.View entering={rise(150, 450)} style={{ gap: 10 }}>
          <StatusButton lime label="Ver vacantes similares" onPress={() => router.navigate({ pathname: "/discover", params: { career: closure.similar.join(",") } })} />
          <StatusButton label="Volver al inicio" onPress={() => router.navigate("/home")} />
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  signature: { marginTop: 14, fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
  tip: {
    marginTop: 14,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.fieldBorder,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  tipIcon: { fontSize: 18, lineHeight: 22 },
  tipText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.bodyOnForest },
});
