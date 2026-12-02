import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeInDown, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EMPTY_DRAFT, type RegisterDraft } from "@/components/register/draft";
import { profileFromDraft } from "@/lib/profile-data";
import { store } from "@/lib/student-store";
import { Step1Basics } from "@/components/register/Step1Basics";
import { Step2Prefs } from "@/components/register/Step2Prefs";
import { Step3Skills } from "@/components/register/Step3Skills";
import { Step4Docs } from "@/components/register/Step4Docs";
import { BackButton, Progress } from "@/components/ui";
import { colors } from "@/constants/theme";

type Step = 1 | 2 | 3 | 4;

const ENTER = FadeInDown.duration(550).delay(120).easing(Easing.bezier(0.2, 0.85, 0.25, 1));
const EXIT = FadeOut.duration(300).easing(Easing.in(Easing.quad));

/**
 * Registro 1–4 on one screen. The illustration and back button stay put; only the
 * form body animates between steps. Signup was step 1 of 5, so these are 2–5.
 * On finish the draft becomes the new account's profile (mock: in memory; Supabase later).
 */
export default function Register() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [step, setStep] = useState<Step>(1);
  const [draft, setDraft] = useState<RegisterDraft>(EMPTY_DRAFT);
  const set = <K extends keyof RegisterDraft>(key: K, value: RegisterDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const screen = useSharedValue(1);
  const screenStyle = useAnimatedStyle(() => ({ opacity: screen.value }));
  const finish = () => {
    store.startNew(profileFromDraft(draft), draft.photoUri ?? null);
    if (reduce) return router.replace("/home");
    screen.set(withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) }));
    setTimeout(() => router.replace("/home"), 320);
  };

  const back = () => {
    if (step > 1) return setStep((s) => (s - 1) as Step);
    if (router.canGoBack()) router.back();
    else router.replace("/signup");
  };
  const next = () => (step < 4 ? setStep((s) => (s + 1) as Step) : finish());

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
          <Progress current={step + 1} />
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
            {step === 3 && <Step3Skills {...props} />}
            {step === 4 && <Step4Docs {...props} onSkip={finish} />}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  back: { position: "absolute", left: 12 },
  progress: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: colors.hairline },
});
