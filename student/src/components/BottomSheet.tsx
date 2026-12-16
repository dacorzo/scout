import { useEffect, useRef, useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFrameDimensions } from "@/components/WebFrame";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { colors } from "@/constants/theme";
import { EASE_OUT } from "@/lib/motion";

const CLOSE_EASE = Easing.bezier(0.5, 0, 0.75, 0.3);

/**
 * Green sheet that slides up over a dark scrim (artboard: shUp 500ms / shDown 340ms).
 * Stays mounted while it animates out, then hides.
 *
 * `onClosed` fires once the native modal is really gone. Open another modal (or the photo
 * picker) from there, never right after closing: iOS won't present a modal while another one
 * is still being dismissed, and the new one gets stuck invisible, blocking every touch.
 */
export function BottomSheet({
  open,
  onClose,
  onClosed,
  label,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onClosed?: () => void;
  label: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { height } = useFrameDimensions();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  const p = useSharedValue(0); // 0 closed → 1 open
  const [sheetH, setSheetH] = useState(height);

  const closedRef = useRef(onClosed);
  useEffect(() => {
    closedRef.current = onClosed;
  });

  useEffect(() => {
    if (!mounted) return;
    const hide = () => {
      setMounted(false);
      // iOS reports the end of the dismissal through onDismiss; elsewhere hiding is immediate
      if (Platform.OS !== "ios") setTimeout(() => closedRef.current?.(), 0);
    };
    if (open) p.set(withTiming(1, { duration: 500, easing: EASE_OUT }));
    else
      p.set(
        withTiming(0, { duration: 340, easing: CLOSE_EASE }, (done) => {
          "worklet";
          if (done) scheduleOnRN(hide);
        }),
      );
  }, [open, mounted, p]);

  const scrim = useAnimatedStyle(() => ({ opacity: p.get() }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.get()) * sheetH * 1.05 }] }));

  // Kept rendered with visible={false} (not unmounted) so iOS calls onDismiss when it's gone
  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      onRequestClose={onClose}
      onDismiss={Platform.OS === "ios" ? () => closedRef.current?.() : undefined}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrim]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" />
        </Animated.View>
        <Animated.View
          onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}
          style={[styles.sheet, { maxHeight: Math.min(760, height - insets.top - 12) }, sheet]}
          accessibilityViewIsModal
          accessibilityLabel={label}
          aria-modal
          role="dialog"
        >
          <View style={styles.handle} />
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 22 }}>
            {children}
          </ScrollView>
          {footer && <View style={{ paddingHorizontal: 22, paddingTop: 16 }}>{footer}</View>}
          <View style={{ height: 24 + insets.bottom }} />
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: "rgba(4,14,5,0.6)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    backgroundColor: colors.forest,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    borderTopWidth: 1,
    borderColor: "rgba(245,245,240,0.12)",
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "rgba(245,245,240,0.3)", alignSelf: "center", marginBottom: 14 },
});
