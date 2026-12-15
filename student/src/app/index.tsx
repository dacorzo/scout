import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFrameDimensions } from "@/components/WebFrame";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScoutMark } from "@/components/ScoutMark";
import { colors, fonts } from "@/constants/theme";
import { enterLive, supabase } from "@/lib/auth";

// Campfire illustration (1615×1184). Its edges are this green, so the screen uses it too:
// the scene blends into the background with no visible edge.
const SCENE = require("@/assets/images/hero-welcome.jpg");
const SCENE_RATIO = 1615 / 1184;
const SCENE_BG = "#133417";
const CAMPFIRE_X = 0.567; // campfire's horizontal position in the image (0–1)
const LOGS_Y = 0.93; // bottom of the students' logs (0–1)
const SCENE_SCALE = 1.1;
const SKY_TOP = 0.12; // empty sky above the moon (0–1); may sit behind the text

// Artboard (390×844): content padding 107 top / 34 bottom / 24 sides; buttons 56 + 4 + 48
const PAD_TOP = 107;
const PAD_BOTTOM = 34;
const SIGNUP_H = 56;
const BUTTON_GAP = 4;
const LOGIN_H = 48;
const SUB_SIZE = 17;

/** letter-spacing in em → React Native points */
const em = (v: number, size: number) => v * size;

/** Welcome — Student (Main artboard). Inter, as in the artboard. */
export default function Welcome() {
  // Signed in from a previous visit: straight back in (Supabase keeps the session on the phone).
  // While that loads, the buttons wait, so nobody starts typing on Iniciar sesión and then gets
  // pulled into the old account. If the student already left this screen, it never redirects.
  const [checking, setChecking] = useState(true);
  const left = useRef(false);
  useEffect(() => {
    const giveUp = setTimeout(() => setChecking(false), 8000); // slow network: show the buttons anyway
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!data.session) return;
        const where = await enterLive();
        if (left.current) return;
        if (where === "home") router.replace("/home");
        else if (where === "register") router.replace("/register");
      })
      .catch(() => null)
      .finally(() => {
        clearTimeout(giveUp);
        setChecking(false);
      });
    return () => clearTimeout(giveUp);
  }, []);
  const go = (path: "/signup" | "/login") => {
    left.current = true;
    router.push(path);
  };


  const { width, height } = useFrameDimensions();
  const insets = useSafeAreaInsets();
  const [textBottom, setTextBottom] = useState(0); // where the logo + heading + subtitle block ends

  // The artboard's 107pt top padding assumes an 844pt-tall screen; short phones (iPhone SE)
  // get a tighter top so the scene keeps its size.
  const padTop = height < 720 ? Math.max(insets.top + 28, 56) : Math.max(PAD_TOP, insets.top + 44);
  const padBottom = Math.max(PAD_BOTTOM, insets.bottom);

  // The scene is a bit wider than the screen with the campfire centred, and the students
  // sit just above "Crear cuenta". Sized from the width so it never crops the people away.
  // 10% larger, growing upward: the bottom edge stays where the base size put it,
  // and it stays centred on the campfire.
  const baseW = width * 1.32;
  const baseH = baseW / SCENE_RATIO;
  const signupTop = height - padBottom - LOGIN_H - BUTTON_GAP - SIGNUP_H;
  const sceneBottom = signupTop - 6 + (1 - LOGS_Y) * baseH;
  // On short screens (iPhone SE) the larger scene would push the moon behind the heading:
  // cap its height so everything below the empty sky starts under the subtitle.
  const maxH = textBottom ? (sceneBottom - textBottom) / (1 - SKY_TOP) : Infinity;
  const sceneH = Math.max(Math.min(baseH * SCENE_SCALE, maxH), width / SCENE_RATIO); // never narrower than the screen
  const sceneW = sceneH * SCENE_RATIO;
  const sceneTop = sceneBottom - sceneH;
  const sceneLeft = width / 2 - CAMPFIRE_X * sceneW;

  // Checking a saved sign-in: the splash (same as the in-app one), never the welcome buttons
  if (checking) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" }} accessibilityLabel="Abriendo Scout">
        <ScoutMark width={110} height={(110 * 1035) / 1190} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Animated.View entering={FadeIn.duration(700)} style={{ position: "absolute", top: sceneTop, left: sceneLeft, width: sceneW, height: sceneH }}>
        <Image source={SCENE} contentFit="cover" style={StyleSheet.absoluteFill} />
      </Animated.View>

      <View style={[styles.content, { paddingTop: padTop, paddingBottom: padBottom }]}>
        <Animated.View entering={FadeInDown.duration(550).delay(80)}>
          <View onLayout={(e) => setTextBottom(padTop + e.nativeEvent.layout.height + 12)}>
          <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="Scout">
            <ScoutMark width={32} height={28} />
            <Text style={styles.wordmark}>scout</Text>
          </View>

          <View style={{ marginTop: 44, alignItems: "center" }}>
            <Text style={styles.heading}>
              <Text style={{ color: colors.offWhite }}>Tu carrera,</Text>
              {"\n"}
              <Text style={{ color: colors.lime }}>por descubrir.</Text>
            </Text>
            {/* Line breaks set by hand so every phone wraps the same: three lines, the last one short */}
            <Text style={styles.sub} accessibilityLabel="Scout conecta a estudiantes con empresas que buscan justo lo que tú ofreces.">
              {"Scout conecta a estudiantes con\nempresas que buscan justo lo que\ntú ofreces."}
            </Text>
          </View>
          </View>
        </Animated.View>

        <View style={{ flex: 1 }} />

        <Animated.View entering={FadeInDown.duration(550).delay(220)} style={{ gap: BUTTON_GAP }}>
          <Pressable
            onPress={() => go("/signup")}
            accessibilityRole="button"
            style={({ pressed }) => [styles.signup, { backgroundColor: pressed ? colors.limeHover : colors.lime }]}
          >
            <Text style={styles.signupText}>Crear cuenta</Text>
          </Pressable>
          <Pressable onPress={() => go("/login")} accessibilityRole="button" style={styles.login}>
            {({ pressed }) => <Text style={[styles.loginText, pressed && { color: colors.lime }]}>Iniciar sesión</Text>}
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SCENE_BG },
  content: { flex: 1, paddingHorizontal: 24 },
  brand: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  wordmark: { fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: em(-0.03, 28), color: colors.lime },
  heading: { fontFamily: fonts.black, fontSize: 40, lineHeight: 42, letterSpacing: em(-0.03, 40), textAlign: "center" },
  sub: { marginTop: 14, fontFamily: fonts.regular, fontSize: SUB_SIZE, lineHeight: SUB_SIZE * 1.45, color: colors.offWhite, textAlign: "center" },
  signup: { width: "100%", height: SIGNUP_H, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  signupText: { fontFamily: fonts.bold, fontSize: 17, letterSpacing: em(-0.01, 17), color: colors.ink },
  login: { height: LOGIN_H, alignItems: "center", justifyContent: "center" },
  loginText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.offWhite },
});
