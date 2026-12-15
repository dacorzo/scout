import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fonts } from "@/constants/theme";
import { subscribeWaking } from "@/lib/waking";

/** «Estamos prendiendo Scout»: shown while a call to the backend takes more than 5 s (lib/waking.ts) */
export function WakingNotice() {
  const [on, setOn] = useState(false);
  const insets = useSafeAreaInsets();
  useEffect(() => subscribeWaking(setOn), []);
  if (!on) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: insets.bottom + 24 }]}>
      <View style={styles.pill} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <View style={styles.dot} />
        <Text style={styles.text}>Estamos prendiendo Scout. Puede tardar un minuto.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center", zIndex: 9999 },
  pill: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.forestDeep, borderColor: colors.lime, borderWidth: 1, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 18 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.lime },
  text: { color: colors.offWhite, fontFamily: fonts.regular, fontSize: 14, flexShrink: 1 },
});
