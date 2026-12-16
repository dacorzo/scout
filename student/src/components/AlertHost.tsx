import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "@/constants/theme";
import { closeAlert, subscribeAlert, type WebAlert } from "@/lib/alert";

/** The browser's version of Alert.alert (see lib/alert.ts). Only mounted on web. */
export function AlertHost() {
  const [alert, setAlert] = useState<WebAlert | null>(null);
  useEffect(() => subscribeAlert(setAlert), []);
  if (!alert) return null;
  const cancel = alert.buttons.find((b) => b.style === "cancel");
  return (
    <View style={styles.scrim} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => closeAlert(cancel)} accessibilityLabel="Cerrar aviso" />
      <View style={styles.card} accessibilityRole="alert">
        <Text style={styles.title}>{alert.title}</Text>
        {!!alert.message && <Text style={styles.body}>{alert.message}</Text>}
        <View style={styles.row}>
          {alert.buttons.map((b, i) => {
            const main = i === alert.buttons.length - 1 && b.style !== "cancel";
            return (
              <Pressable
                key={`${alert.id}-${i}`}
                onPress={() => closeAlert(b)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.btn, main ? styles.btnMain : styles.btnPlain, pressed && { opacity: 0.8 }]}
              >
                <Text style={[styles.btnText, { color: main ? colors.forest : b.style === "destructive" ? colors.error : colors.offWhite }]}>{b.text ?? "OK"}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: 24, zIndex: 10000 },
  card: { width: "100%", maxWidth: 360, backgroundColor: colors.forestDeep, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: colors.backBorder },
  title: { color: colors.offWhite, fontFamily: fonts.bold, fontSize: 18, marginBottom: 8 },
  body: { color: colors.bodyOnForest, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  row: { flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: 10, marginTop: 18 },
  btn: { borderRadius: 999, paddingHorizontal: 18, height: 42, justifyContent: "center" },
  btnMain: { backgroundColor: colors.lime },
  btnPlain: { borderWidth: 1, borderColor: colors.fieldBorder },
  btnText: { fontFamily: fonts.semibold, fontSize: 15 },
});
