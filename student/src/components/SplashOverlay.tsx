import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { ScoutMark } from "@/components/ScoutMark";
import { colors } from "@/constants/theme";

// Same look as the native splash in app.json (forest, mark ~110pt wide), so a real build hands
// over without a jump; Expo Go never shows the native one, so this is what you see there.
const MARK_W = 110;
const MARK_H = (MARK_W * 1035) / 1190;
const HOLD = 800; // ms on screen once the app is ready
const FADE = 450;

/** In-app splash: the Scout mark on green, then a fade into the app once `ready`. */
export function SplashOverlay({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(1); // 1 visible → 0 gone

  useEffect(() => {
    if (!ready) return;
    p.set(
      withDelay(
        HOLD,
        withTiming(0, { duration: reduce ? 150 : FADE, easing: Easing.bezier(0.4, 0, 0.2, 1) }, (done) => {
          "worklet";
          if (done) scheduleOnRN(onDone);
        }),
      ),
    );
  }, [ready, reduce, p, onDone]);

  const screen = useAnimatedStyle(() => ({ opacity: p.get() }));
  // The mark grows a touch as it fades, like stepping through it
  const mark = useAnimatedStyle(() => ({ transform: [{ scale: reduce ? 1 : 1 + (1 - p.get()) * 0.12 }] }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, screen]} pointerEvents={ready ? "none" : "auto"} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.center}>
        <Animated.View style={mark}>
          <ScoutMark width={MARK_W} height={MARK_H} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.forest, zIndex: 100 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
