import { useState, type ComponentProps } from "react";
import { ActivityIndicator, Platform, RefreshControl, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { colors, fonts } from "@/constants/theme";

const THRESHOLD = 90; // how far to pull before letting go refreshes
const HEADER_H = 56; // space the "Actualizando…" row keeps while it loads

type Phase = "idle" | "pulling" | "ready" | "refreshing";
const PHASES: Phase[] = ["idle", "pulling", "ready", "refreshing"];

type Props = Omit<ComponentProps<typeof Animated.ScrollView>, "style"> & { style?: StyleProp<ViewStyle>; onRefresh: () => Promise<unknown> };

/**
 * A ScrollView you pull down to reload. While pulling it says «Sigue deslizando para actualizar»;
 * past the threshold, «Suelta para actualizar»; letting go there shows «Actualizando…» until
 * `onRefresh` finishes. iOS draws this row behind the content (the scroll bounces past the top);
 * Android doesn't bounce, so it gets the system's pull-to-refresh spinner instead.
 */
export function RefreshScroll({ onRefresh, children, style, ...rest }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const pull = useSharedValue(0);
  const phaseIndex = useSharedValue(0);

  const run = () => {
    setPhase("refreshing");
    onRefresh()
      .catch(() => null)
      .finally(() => {
        phaseIndex.set(0);
        setPhase("idle");
      });
  };

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = Math.max(0, -e.contentOffset.y);
      pull.set(y);
      if (phaseIndex.get() === 3) return;
      const next = y > THRESHOLD ? 2 : y > 6 ? 1 : 0;
      if (next !== phaseIndex.get()) {
        phaseIndex.set(next);
        scheduleOnRN(setPhase, PHASES[next]);
      }
    },
    onEndDrag: (e) => {
      if (phaseIndex.get() !== 3 && -e.contentOffset.y > THRESHOLD) {
        phaseIndex.set(3);
        scheduleOnRN(run);
      }
    },
  });

  const row = useAnimatedStyle(() => ({
    opacity: phaseIndex.get() === 3 ? 1 : Math.min(1, pull.get() / 50),
    transform: [{ translateY: Math.min(pull.get(), HEADER_H + 20) / 2 - HEADER_H / 2 + 8 }],
  }));
  const arrow = useAnimatedStyle(() => ({
    transform: [{ rotate: withTiming(phaseIndex.get() === 2 ? "180deg" : "0deg", { duration: 160 }) }],
  }));

  if (Platform.OS !== "ios") {
    return (
      <Animated.ScrollView
        style={style}
        refreshControl={<RefreshControl refreshing={phase === "refreshing"} onRefresh={run} tintColor={colors.lime} colors={[colors.forest]} progressBackgroundColor={colors.lime} />}
        {...rest}
      >
        {children}
      </Animated.ScrollView>
    );
  }

  const refreshing = phase === "refreshing";
  return (
    <View style={[{ flex: 1 }, style]}>
      <Animated.View style={[styles.row, row]} pointerEvents="none" accessibilityLiveRegion="polite">
        {refreshing ? (
          <ActivityIndicator color={colors.lime} />
        ) : (
          <Animated.View style={arrow}>
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.lime} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M12 5v14M5 12l7 7 7-7" />
            </Svg>
          </Animated.View>
        )}
        <Text style={styles.text}>{refreshing ? "Actualizando…" : phase === "ready" ? "Suelta para actualizar" : "Sigue deslizando para actualizar"}</Text>
      </Animated.View>
      <Animated.ScrollView
        style={{ flex: 1 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        // Keeps the "Actualizando…" row in view while it loads
        contentInset={{ top: refreshing ? HEADER_H : 0 }}
        {...rest}
      >
        {children}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: "absolute", top: 0, left: 0, right: 0, height: HEADER_H, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  text: { fontFamily: fonts.semibold, fontSize: 13, color: colors.lime },
});
