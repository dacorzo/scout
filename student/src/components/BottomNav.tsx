import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Bookmark, Compass, HomeIcon, ProfileIcon } from "@/components/icons";
import { colors, fonts } from "@/constants/theme";

export type Tab = "inicio" | "descubrir" | "guardadas" | "perfil";

const TABS: { key: Tab; label: string; Icon: typeof HomeIcon }[] = [
  { key: "inicio", label: "Inicio", Icon: HomeIcon },
  { key: "descubrir", label: "Descubrir", Icon: Compass },
  { key: "guardadas", label: "Guardadas", Icon: Bookmark },
  { key: "perfil", label: "Perfil", Icon: ProfileIcon },
];

const POP = Easing.bezier(0.3, 1.4, 0.5, 1);

/** The active icon pops in when the screen mounts (0.7 → 1.18 → 1, 450ms). */
function PopIn({ children }: { children: React.ReactNode }) {
  const scale = useSharedValue(0.7);
  useEffect(() => {
    scale.set(withSequence(withTiming(1.18, { duration: 270, easing: POP }), withTiming(1, { duration: 180, easing: POP })));
  }, [scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Student bottom navigation. No routing yet: onPress just reports the tab. */
export function BottomNav({ active, onPress }: { active: Tab; onPress?: (tab: Tab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(28, insets.bottom) }]} accessibilityRole="tablist" accessibilityLabel="Principal">
      {TABS.map(({ key, label, Icon }) => {
        const current = key === active;
        return (
          <Pressable
            key={key}
            onPress={() => (onPress ? onPress(key) : console.log("tab", key))}
            accessibilityRole="tab"
            accessibilityState={{ selected: current }}
            accessibilityLabel={label}
            style={styles.tab}
          >
            {({ pressed }) => {
              const color = current || pressed ? colors.lime : colors.textMuted;
              const icon = <Icon size={22} color={color} />;
              return (
                <>
                  {current ? <PopIn>{icon}</PopIn> : icon}
                  <Text maxFontSizeMultiplier={1.2} style={[styles.label, { color, fontFamily: current ? fonts.bold : fonts.regular }]}>{label}</Text>
                </>
              );
            }}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: "row",
    paddingTop: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.fieldBg,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  tab: { flex: 1, height: 52, alignItems: "center", justifyContent: "center", gap: 4 },
  label: { fontSize: 11, lineHeight: 14 },
});
