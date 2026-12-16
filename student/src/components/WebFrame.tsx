import { useEffect, type ReactNode } from "react";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";

import { AlertHost } from "@/components/AlertHost";
import { WakingNotice } from "@/components/WakingNotice";
import { colors } from "@/constants/theme";

/**
 * In a browser wider than 500 px the app is shown in a centred 430 px column with the brand
 * green on the sides (the app is designed for a phone). On the phone nothing changes.
 * Anything that sizes itself from the window must use useFrameDimensions() instead of
 * useWindowDimensions(), so it measures the column.
 */
export const FRAME_WIDTH = 430;
const WIDE = 500;

const isWide = (width: number) => Platform.OS === "web" && width > WIDE;

export function useFrameDimensions() {
  const d = useWindowDimensions();
  return isWide(d.width) ? { ...d, width: FRAME_WIDTH } : d;
}

// react-native-web puts <Modal> in its own element at the end of <body>, outside the column:
// on a wide window those elements are kept to the column too.
const MODAL_CSS = `@media (min-width: ${WIDE + 1}px) {
  body > div:not(#root) { position: fixed; top: 0; bottom: 0; left: 50%; width: ${FRAME_WIDTH}px; margin-left: -${FRAME_WIDTH / 2}px; transform: translateZ(0); overflow: hidden; pointer-events: none; }
  body > div:not(#root) > * { pointer-events: auto; }
}`;

export function WebFrame({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const tag = document.createElement("style");
    tag.textContent = MODAL_CSS;
    document.head.appendChild(tag);
    return () => tag.remove();
  }, []);
  if (Platform.OS !== "web")
    return (
      <>
        {children}
        <WakingNotice />
      </>
    );
  const wide = isWide(width);
  return (
    <View style={styles.outer}>
      {/* transform makes position: fixed children stay inside the column */}
      <View style={[styles.column, wide && { width: FRAME_WIDTH, transform: "translateZ(0)" }]}>
        {children}
        <WakingNotice />
        <AlertHost />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, alignItems: "center", backgroundColor: colors.forest },
  column: { flex: 1, width: "100%", overflow: "hidden" },
});
