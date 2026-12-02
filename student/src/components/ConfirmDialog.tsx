import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { colors, fonts } from "@/constants/theme";
import { pop } from "@/lib/motion";

/**
 * Centred "are you sure?" card over a dark scrim. `tone` colours the confirm button:
 * lime for a happy decision, danger (salmon outline) for one that can't be taken back.
 */
export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  tone = "lime",
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: "lime" | "danger";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const danger = tone === "danger";
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityRole="button" accessibilityLabel={cancelLabel} />
        <Animated.View entering={pop(0, 350)} style={styles.card} accessibilityViewIsModal role="alertdialog" aria-modal>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          <Text style={styles.body}>{body}</Text>
          <View style={{ marginTop: 22, gap: 10, alignSelf: "stretch" }}>
            {danger ? (
              <>
                <Button label={cancelLabel} lime onPress={onCancel} />
                <Button label={confirmLabel} danger onPress={onConfirm} />
              </>
            ) : (
              <>
                <Button label={confirmLabel} lime onPress={onConfirm} />
                <Button label={cancelLabel} onPress={onCancel} />
              </>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

function Button({ label, lime, danger, onPress }: { label: string; lime?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        lime
          ? { backgroundColor: pressed ? colors.limeHover : colors.lime }
          : [{ borderWidth: 1.5, borderColor: danger ? "rgba(255,155,133,0.6)" : "rgba(245,245,240,0.25)" }, pressed && { backgroundColor: "rgba(245,245,240,0.06)" }],
      ]}
    >
      <Text style={[styles.buttonText, { color: lime ? colors.ink : danger ? "#ff9b85" : colors.offWhite }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(6,26,8,0.75)", alignItems: "center", justifyContent: "center", padding: 20 },
  card: { alignSelf: "stretch", backgroundColor: colors.ink, borderRadius: 20, paddingTop: 28, paddingHorizontal: 24, paddingBottom: 24, alignItems: "center" },
  title: { fontFamily: fonts.black, fontSize: 24, lineHeight: 28, letterSpacing: -0.72, color: colors.offWhite, textAlign: "center" },
  body: { marginTop: 10, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: "rgba(245,245,240,0.8)", textAlign: "center" },
  button: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
