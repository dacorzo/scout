import { Asset } from "expo-asset";
import { getContentUriAsync } from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

import { Close } from "@/components/icons";
import { colors, fonts } from "@/constants/theme";
import { api } from "@/lib/api";
import type { ProfileDoc } from "@/lib/profile-data";

/** Where a document's file lives on this device: picked files have a uri, demo files are bundled assets */
async function fileUri(doc: ProfileDoc): Promise<string | null> {
  if (doc.uri) return doc.uri;
  if (doc.asset) {
    const a = Asset.fromModule(doc.asset);
    await a.downloadAsync();
    return a.localUri ?? a.uri;
  }
  // Live accounts: a 10-minute link from the backend, asked for right before opening
  const m = /^doc(\d+)$/.exec(doc.id);
  if (m) return (await api<{ url: string }>(`/estudiante/documentos/${m[1]}/liga`)).url;
  return null;
}

/**
 * Open a document from the profile:
 * - links → in-app browser
 * - PDFs on iOS → full-screen viewer (WebView renders PDFs natively)
 * - PDFs on Android → the phone's PDF app (Android's WebView can't show PDFs)
 * - web preview → new tab
 * Render `viewer` in the same tree (inside a modal, if called from one, so iOS can stack it).
 */
export function useDocumentPreview() {
  const [open, setOpen] = useState<{ doc: ProfileDoc; uri: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preview = async (doc: ProfileDoc) => {
    setError(null);
    if (doc.url) {
      await WebBrowser.openBrowserAsync(doc.url).catch(() => null);
      return;
    }
    const uri = await fileUri(doc).catch(() => null);
    if (!uri) return setError("Este documento todavía no se puede abrir.");
    if (Platform.OS === "web") {
      window.open(uri, "_blank");
    } else if (Platform.OS === "android") {
      try {
        const data = uri.startsWith("file://") ? await getContentUriAsync(uri) : uri;
        await IntentLauncher.startActivityAsync("android.intent.action.VIEW", { data, flags: 1, type: "application/pdf" });
      } catch {
        setError("No encontramos una app para abrir PDFs en tu teléfono.");
      }
    } else {
      setOpen({ doc, uri });
    }
  };

  const viewer = (
    <>
      <DocumentViewer doc={open?.doc ?? null} uri={open?.uri ?? null} onClose={() => setOpen(null)} />
      {error && (
        <Text style={styles.error} accessibilityRole="alert" onPress={() => setError(null)}>
          {error}
        </Text>
      )}
    </>
  );

  return { preview, viewer };
}

/** Full-screen PDF viewer (iOS) */
function DocumentViewer({ doc, uri, onClose }: { doc: ProfileDoc | null; uri: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  if (!doc || !uri) return null;
  // Read access to the file's folder, so WKWebView can load a local PDF
  const folder = uri.slice(0, uri.lastIndexOf("/") + 1);

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.name} numberOfLines={1}>{doc.name}</Text>
            <Text style={[styles.tag, doc.isDefault && { color: colors.lime }]}>{doc.tag}</Text>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar documento" hitSlop={10} style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}>
            <Close size={20} color={colors.offWhite} strokeWidth={2.4} />
          </Pressable>
        </View>
        <View style={styles.page}>
          <WebView
            source={{ uri }}
            originWhitelist={["*"]}
            allowFileAccess
            allowingReadAccessToURL={uri.startsWith("file://") ? folder : undefined}
            onLoadEnd={() => setLoading(false)}
            style={{ flex: 1, backgroundColor: colors.offWhite }}
          />
          {loading && <ActivityIndicator color={colors.forest} style={StyleSheet.absoluteFill} />}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  header: { paddingHorizontal: 20, paddingVertical: 14, flexDirection: "row", alignItems: "center", gap: 14 },
  name: { fontFamily: fonts.bold, fontSize: 16, color: colors.offWhite },
  tag: { marginTop: 2, fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(245,245,240,0.1)", alignItems: "center", justifyContent: "center" },
  page: { flex: 1, backgroundColor: colors.offWhite, borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: "hidden" },
  error: { marginTop: 8, fontFamily: fonts.regular, fontSize: 13, color: colors.error },
});
