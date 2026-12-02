import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { colors, fonts } from "@/constants/theme";

/** 72pt match ring used on green cards (Inicio "Vacantes para ti", Descubrir grid). */
export function MatchRing({ match }: { match: number }) {
  const r = 30;
  return (
    <View style={styles.box}>
      <Svg width={72} height={72} style={StyleSheet.absoluteFill}>
        <Circle cx={36} cy={36} r={r} stroke={colors.track} strokeWidth={8} fill="none" />
        <Circle
          cx={36}
          cy={36}
          r={r}
          stroke={colors.lime}
          strokeWidth={8}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${(match / 100) * 2 * Math.PI * r} 999`}
          transform="rotate(-90 36 36)"
        />
      </Svg>
      <Text style={styles.pct} maxFontSizeMultiplier={1.15}>{match}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: 72, height: 72, alignItems: "center", justifyContent: "center" },
  pct: { fontFamily: fonts.black, fontSize: 18, letterSpacing: -0.54, color: colors.offWhite },
});
