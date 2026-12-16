import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { showAlert } from "@/lib/alert";
import { useFrameDimensions } from "@/components/WebFrame";
import Animated, { Easing, FadeInDown, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { draftActivas, EMPTY_DRAFT, type RegisterDraft } from "@/components/register/draft";
import { ApiError, supabase } from "@/lib/api";
import { startLiveFrom } from "@/lib/auth";
import { registerStudent } from "@/lib/live";
import { profileFromDraft } from "@/lib/profile-data";
import { store } from "@/lib/student-store";
import { Step1Basics } from "@/components/register/Step1Basics";
import { Step2Prefs } from "@/components/register/Step2Prefs";
import { Step3Skills } from "@/components/register/Step3Skills";
import { Step4Docs } from "@/components/register/Step4Docs";
import { StepPriorities } from "@/components/register/StepPriorities";
import { MINIMO_PARA_ORDENAR } from "@/lib/priorities";
import { BackButton, Progress } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";

// 1 datos · 2 preferencias · 3 qué es lo más importante (se salta con menos de 2 preferencias) · 4 habilidades · 5 documentos
type Step = 1 | 2 | 3 | 4 | 5;

const ENTER = FadeInDown.duration(550).delay(120).easing(Easing.bezier(0.2, 0.85, 0.25, 1));
const EXIT = FadeOut.duration(300).easing(Easing.in(Easing.quad));

/**
 * Registro 1–5 on one screen (3, ordering their preferences, only with 2 or more). The illustration and back button stay put; only the
 * form body animates between steps. Signup was step 1 of 5, so these are 2–5.
 * On finish: signed in → everything goes to the backend and the account becomes live;
 * no session (dev shortcut) → a local account with the draft as its profile.
 */
export default function Register() {
  const { width } = useFrameDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [step, setStep] = useState<Step>(1);
  const [draft, setDraft] = useState<RegisterDraft>(EMPTY_DRAFT);
  const set = <K extends keyof RegisterDraft>(key: K, value: RegisterDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const screen = useSharedValue(1);
  const screenStyle = useAnimatedStyle(() => ({ opacity: screen.value }));
  const [saving, setSaving] = useState(false);
  const leave = () => {
    if (reduce) return router.replace("/home");
    screen.set(withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) }));
    setTimeout(() => router.replace("/home"), 320);
  };
  const finish = async () => {
    if (saving) return;
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      setSaving(true);
      try {
        const { yo, failed } = await registerStudent(draft);
        await startLiveFrom(yo);
        leave();
        if (failed.length) showAlert("Tu cuenta está lista", `No pudimos subir ${failed.join(", ")}. Puedes subirlo después desde Editar perfil.`);
      } catch (e) {
        const fields = e instanceof ApiError ? e.campos.map((c) => `• ${c.mensaje}`) : [];
        showAlert("No pudimos terminar tu registro", fields.length ? fields.join("\n") : e instanceof Error ? e.message : "Inténtalo de nuevo.");
      } finally {
        setSaving(false);
      }
      return;
    }
    store.startNew(profileFromDraft(draft), draft.photoUri ?? null);
    if (reduce) return router.replace("/home");
    screen.set(withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) }));
    setTimeout(() => router.replace("/home"), 320);
  };

  const ranks = draftActivas(draft).length >= MINIMO_PARA_ORDENAR;
  const back = () => {
    if (step === 4 && !ranks) return setStep(2);
    if (step > 1) return setStep((s) => (s - 1) as Step);
    if (router.canGoBack()) router.back();
    else router.replace("/signup");
  };
  const next = () => (step === 2 && !ranks ? setStep(4) : step < 5 ? setStep((s) => (s + 1) as Step) : finish());

  const k = Math.min(width / 390, 1.2);
  const props = { draft, set, onNext: next };

  return (
    <Animated.View style={[styles.screen, screenStyle]}>
      {/* Fixed header: illustration + progress (doesn't animate between steps) */}
      <View style={{ paddingTop: insets.top }}>
        <View style={{ height: 230 * k, alignItems: "center", justifyContent: "flex-end" }}>
          <Image source={require("@/assets/images/hero-register.jpg")} contentFit="contain" style={{ width: 273 * k, height: 215 * k }} />
        </View>
        <View style={[styles.back, { top: insets.top + 10 }]}>
          <BackButton onPress={back} label={step > 1 ? "Paso anterior" : "Regresar a crear cuenta"} />
        </View>
        <View style={styles.progress}>
          <Progress current={ranks || step < 3 ? step + 1 : step} total={ranks ? 6 : 5} />
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Animated.View key={step} entering={reduce ? undefined : ENTER} exiting={reduce ? undefined : EXIT} style={{ flex: 1 }}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: Math.max(insets.bottom, 16) + 12, gap: step === 1 ? 22 : 28 }}
          >
            {step === 1 && <Step1Basics {...props} />}
            {step === 2 && <Step2Prefs {...props} />}
            {step === 3 && <StepPriorities {...props} />}
            {step === 4 && <Step3Skills {...props} />}
            {step === 5 && <Step4Docs {...props} onSkip={finish} />}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
      {saving && (
        <View style={styles.saving} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.lime} />
          <Text style={styles.savingText}>Creando tu perfil…</Text>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  back: { position: "absolute", left: 12 },
  saving: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(16,55,19,0.92)", alignItems: "center", justifyContent: "center", gap: 14 },
  savingText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.offWhite },
  progress: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: colors.hairline },
});
