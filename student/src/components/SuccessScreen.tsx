import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useFrameDimensions } from "@/components/WebFrame";
import Animated, { LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fonts } from "@/constants/theme";
import { pop, rise } from "@/lib/motion";

// Flag-on-the-summit badge (corners made transparent from the original artwork)
const SUMMIT = require("@/assets/images/summit-badge.png");

/**
 * Full-screen win: summit badge, title and message centred between the badge and the buttons.
 * Used after "Me interesa" ("Listo") and after sending an application; later for accepted offers.
 */
export function SuccessScreen({
  title,
  message,
  note,
  primary,
  secondary,
  extra,
  overlay,
  style,
}: {
  title: string;
  message: string;
  note?: string; // extra lime line (e.g. Super like count)
  primary: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
  extra?: ReactNode; // custom second button (e.g. a timed "Deshacer"); may unmount — the rest slides into place
  overlay?: ReactNode; // drawn over everything (e.g. confetti)
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useFrameDimensions();
  // 422pt illustration area with a 300pt badge; shorter phones scale it down
  const area = Math.min(422, height * 0.5);
  const art = Math.min(300, area - 16 - insets.top, height * 0.36);
  const big = title.length <= 8; // "Listo" is huge; longer titles drop to a size that fits two lines

  return (
    <Animated.View entering={rise(0, 450)} style={[styles.screen, { paddingTop: insets.top, paddingBottom: Math.max(30, insets.bottom + 12) }, style]}>
      <View style={{ height: area - insets.top, justifyContent: "flex-end", alignItems: "center", paddingBottom: 8 }}>
        <Animated.View entering={pop(150)} style={{ width: art, height: art }}>
          <Image source={SUMMIT} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityLabel="Bandera de Scout en la cima de una montaña" />
        </Animated.View>
      </View>

      <Animated.View layout={LinearTransition.duration(300)} style={{ flex: 1, justifyContent: "center", alignItems: "center", paddingVertical: 20 }}>
        <Animated.Text entering={rise(350)} style={[styles.title, !big && styles.titleLong]} accessibilityRole="header">
          {title}
        </Animated.Text>
        <Animated.Text entering={rise(450)} style={styles.message}>{message}</Animated.Text>
        {note && <Animated.Text entering={rise(450)} style={styles.note}>{note}</Animated.Text>}
      </Animated.View>

      <Animated.View entering={rise(550)} layout={LinearTransition.duration(300)} style={{ alignSelf: "stretch", gap: 10 }}>
        <Pressable onPress={primary.onPress} accessibilityRole="button" style={({ pressed }) => [styles.button, { backgroundColor: pressed ? colors.limeHover : colors.lime }]}>
          <Text style={[styles.buttonText, { color: colors.ink }]}>{primary.label}</Text>
        </Pressable>
        {secondary && (
          <Pressable onPress={secondary.onPress} accessibilityRole="button" style={({ pressed }) => [styles.button, styles.outline, pressed && { backgroundColor: "rgba(245,245,240,0.06)" }]}>
            <Text style={[styles.buttonText, { color: colors.offWhite }]}>{secondary.label}</Text>
          </Pressable>
        )}
        {extra}
      </Animated.View>
      {overlay}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest, paddingHorizontal: 24, alignItems: "center" },
  title: { fontFamily: fonts.black, fontSize: 64, lineHeight: 66, letterSpacing: -3.2, color: colors.offWhite, textAlign: "center" },
  titleLong: { fontSize: 40, lineHeight: 42, letterSpacing: -1.6 },
  message: { marginTop: 14, maxWidth: 330, fontFamily: fonts.regular, fontSize: 19, lineHeight: 27, color: colors.bodyOnForest, textAlign: "center" },
  note: { marginTop: 12, maxWidth: 330, fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24, color: colors.lime, textAlign: "center" },
  button: { height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  outline: { borderWidth: 1.5, borderColor: colors.offWhite },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
