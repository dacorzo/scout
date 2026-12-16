import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useFrameDimensions } from "@/components/WebFrame";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";

import { colors } from "@/constants/theme";

const COLORS = [colors.lime, colors.offWhite, "#ffd666", "#7fd1b9", colors.limeHover];
const COUNT = 46;

// Deterministic "random" so every burst looks the same and renders stay pure
const rand = (k: number, salt: number) => {
  const x = Math.sin(k * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** One burst of confetti falling from the top for ~2.5 s, then gone. Skipped with Reduce Motion. */
export function Confetti() {
  const reduce = useReducedMotion();
  const { width, height } = useFrameDimensions();
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: COUNT }, (_, k) => (
        <Piece key={k} k={k} width={width} height={height} />
      ))}
    </View>
  );
}

const FALL = Easing.bezier(0.35, 0.1, 0.7, 1);

function Piece({ k, width, height }: { k: number; width: number; height: number }) {
  const x0 = rand(k, 1) * width;
  const drift = (rand(k, 2) - 0.5) * 120;
  const delay = rand(k, 3) * 450;
  const duration = 1800 + rand(k, 4) * 900;
  const spin = (rand(k, 5) > 0.5 ? 1 : -1) * (360 + rand(k, 6) * 540);
  const w = 6 + rand(k, 7) * 5;
  const h = w * (1.4 + rand(k, 8));
  const color = COLORS[k % COLORS.length];

  const t = useSharedValue(0);
  const o = useSharedValue(1);
  useEffect(() => {
    t.set(withDelay(delay, withTiming(1, { duration, easing: FALL })));
    o.set(withDelay(delay + duration * 0.7, withTiming(0, { duration: duration * 0.3 })));
  }, [t, o, delay, duration]);

  // Flutter: squash on the X axis as it spins, like paper turning over
  const flip = useSharedValue(1);
  useEffect(() => {
    flip.set(withDelay(delay, withSequence(...Array.from({ length: 6 }, (_, i) => withTiming(i % 2 ? 1 : 0.2, { duration: duration / 6 })))));
  }, [flip, delay, duration]);

  const style = useAnimatedStyle(() => {
    const p = t.get();
    return {
      opacity: o.get(),
      transform: [
        { translateX: x0 + drift * p + Math.sin(p * Math.PI * 3 + k) * 14 },
        { translateY: -30 + (height + 60) * p },
        { rotate: `${spin * p}deg` },
        { scaleX: flip.get() },
      ],
    };
  });

  return <Animated.View style={[{ position: "absolute", top: 0, left: 0, width: w, height: h, borderRadius: 2, backgroundColor: color }, style]} />;
}
