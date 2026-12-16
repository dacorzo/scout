import { Image, type ImageSource } from "expo-image";
import { forwardRef, useCallback, useEffect, useImperativeHandle, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useFrameDimensions } from "@/components/WebFrame";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/ui";
import { colors } from "@/constants/theme";

/**
 * Hero banner + green card, the layout shared by Log in and Sign up (artboards are 390×844).
 * Enter: screen fades in, banner drifts down, card slides up.
 * Leave (ref.leave(cb)): card slides down and the screen fades, then cb runs (navigation).
 */

/** Where the illustration sits inside the banner, in artboard points (390 wide); scaled to the screen. */
export type HeroCrop = { source: ImageSource; left: number; top: number; width: number; height: number };

export type AuthShellHandle = { leave: (then: () => void) => void };

const EASE_DRIFT = Easing.bezier(0.2, 0.8, 0.2, 1);
const EASE_UP = Easing.bezier(0.2, 0.85, 0.25, 1);
const EASE_DOWN = Easing.bezier(0.55, 0, 0.75, 0.2);
const LEAVE_MS = 420;

export const AuthShell = forwardRef<AuthShellHandle, { hero: HeroCrop; bannerHeight: number; cardTop: number; onBack: () => void; children: ReactNode }>(
  function AuthShell({ hero, bannerHeight, cardTop, onBack, children }, ref) {
    const { width, height } = useFrameDimensions();
    const insets = useSafeAreaInsets();
    const reduce = useReducedMotion();
    const k = width / 390; // artboard → screen
    const ms = (n: number) => (reduce ? 1 : n);

    const screen = useSharedValue(reduce ? 1 : 0);
    const drift = useSharedValue(reduce ? 0 : -18);
    const card = useSharedValue(reduce ? 0 : height);

    useEffect(() => {
      screen.set(withTiming(1, { duration: ms(350), easing: Easing.out(Easing.quad) }));
      drift.set(withTiming(0, { duration: ms(700), easing: EASE_DRIFT }));
      card.set(withDelay(ms(80), withTiming(0, { duration: ms(550), easing: EASE_UP })));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const leave = useCallback(
      (then: () => void) => {
        if (reduce) return then();
        card.set(withTiming(height, { duration: 380, easing: EASE_DOWN }));
        screen.set(withDelay(120, withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) })));
        setTimeout(then, LEAVE_MS);
      },
      [reduce, height, card, screen],
    );
    useImperativeHandle(ref, () => ({ leave }), [leave]);

    const screenStyle = useAnimatedStyle(() => ({ opacity: screen.value }));
    const heroStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drift.value }] }));
    const cardStyle = useAnimatedStyle(() => ({ transform: [{ translateY: card.value }] }));

    const bannerH = bannerHeight * k;
    return (
      <Animated.View style={[styles.screen, screenStyle]}>
        <View style={[styles.banner, { height: bannerH }]}>
          <Animated.View style={heroStyle}>
            <Image
              source={hero.source}
              contentFit="cover"
             
              style={{ position: "absolute", left: hero.left * k, top: hero.top * k, width: hero.width * k, height: hero.height * k }}
            />
          </Animated.View>
        </View>

        <View style={[styles.back, { top: Math.max(insets.top, 20) + 10 }]}>
          <BackButton onPress={onBack} />
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }} pointerEvents="box-none">
          <View style={{ height: cardTop * k }} pointerEvents="none" />
          <Animated.View style={[styles.card, cardStyle]}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 24, paddingTop: 26, paddingBottom: Math.max(insets.bottom, 16) + 18, flexGrow: 1 }}
            >
              {children}
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
    );
  },
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  banner: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden", backgroundColor: colors.forest },
  back: { position: "absolute", left: 12, zIndex: 2 },
  card: { flex: 1, backgroundColor: colors.forest, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
});
