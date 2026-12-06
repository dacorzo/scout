import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useDocumentPreview } from "@/components/DocumentPreview";
import { Field } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";
import { LINK_TAGS, linkKind, type ProfileDoc } from "@/lib/profile-data";

/** The first CV is the default one; tags follow from type and order */
export const retag = (docs: ProfileDoc[]) => {
  let firstCv = true;
  return docs.map((d) => {
    if (d.type !== "cv") return d;
    const isDefault = firstCv;
    firstCv = false;
    return { ...d, isDefault, tag: isDefault ? "CV · predeterminado" : "CV" };
  });
};

/**
 * Documents: tap one to open it, set another CV as the default, remove, upload PDFs, add a link.
 * Used by Editar perfil and by Perfil's "Editar" on Documentos.
 */
export function DocsEditor({ docs, onChange }: { docs: ProfileDoc[]; onChange: (d: ProfileDoc[]) => void }) {
  const [link, setLink] = useState("");
  const { preview, viewer } = useDocumentPreview();

  const pickPdf = async (type: "cv" | "doc") => {
    const res = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
    if (res.canceled) return;
    const f = res.assets[0];
    const doc: ProfileDoc = { id: `d${Date.now()}`, name: f.name, tag: type === "cv" ? "CV" : "Documento", type, uri: f.uri }; // TODO: upload to Supabase Storage
    onChange(retag([...docs, doc]));
  };
  const addLink = () => {
    const url = link.trim();
    if (!url) return;
    const full = /^https?:\/\//.test(url) ? url : `https://${url}`;
    // LinkedIn, GitHub or portafolio, from the address. One of each: a new one replaces the old.
    const kind = linkKind(full);
    const others = docs.filter((d) => !(d.type === "link" && (d.link ?? linkKind(d.url ?? "")) === kind));
    onChange([...others, { id: `link-${kind}-${Date.now()}`, name: url.replace(/^https?:\/\/(www\.)?/, ""), tag: LINK_TAGS[kind], type: "link", link: kind, url: full }]);
    setLink("");
  };
  const makeDefault = (d: ProfileDoc) => onChange(retag([d, ...docs.filter((x) => x.id !== d.id)]));

  return (
    <View style={{ gap: 10 }}>
      {docs.length === 0 && <Text style={styles.empty}>Sube tu CV para postularte más rápido.</Text>}
      {docs.map((d) => (
        <View key={d.id} style={styles.entry}>
          <Pressable
            onPress={() => preview(d)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${d.name}, ${d.tag}`}
            style={({ pressed }) => [{ flex: 1, minWidth: 0 }, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.title} numberOfLines={1}>{d.name}</Text>
            <Text style={[styles.sub, d.isDefault && { color: colors.lime }]}>
              {d.tag} · <Text style={styles.open}>{d.type === "link" ? "Abrir enlace" : "Ver"}</Text>
            </Text>
            {d.type === "cv" && !d.isDefault && (
              <Text onPress={() => makeDefault(d)} accessibilityRole="button" style={styles.makeDefault}>
                Usar como predeterminado
              </Text>
            )}
          </Pressable>
          <Pressable onPress={() => onChange(retag(docs.filter((x) => x.id !== d.id)))} accessibilityRole="button" accessibilityLabel={`Quitar ${d.name}`} hitSlop={8}>
            {({ pressed }) => <Text style={[styles.remove, pressed && { opacity: 0.6 }]}>Quitar</Text>}
          </Pressable>
        </View>
      ))}
      <AddRow label="Subir CV (PDF)" onPress={() => pickPdf("cv")} />
      <AddRow label="Subir otro documento (PDF)" onPress={() => pickPdf("doc")} />
      <View style={{ marginTop: 4, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ flex: 1 }}>
          <Field
            value={link}
            onChangeText={setLink}
            placeholder="Enlace a LinkedIn, GitHub o portafolio"
            height={40}
            autoCapitalize="none"
            keyboardType="url"
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={addLink}
            accessibilityLabel="Enlace a LinkedIn, GitHub o portafolio"
            style={{ borderRadius: 10, fontSize: 15, paddingHorizontal: 14 }}
          />
        </View>
        <Pressable onPress={addLink} accessibilityRole="button" hitSlop={8} disabled={!link.trim()} style={{ opacity: link.trim() ? 1 : 0.5 }}>
          <Text style={styles.addText}>Agregar</Text>
        </Pressable>
      </View>
      {viewer}
    </View>
  );
}

function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.addRow, pressed && { borderColor: colors.lime }]}>
      <Text style={styles.addRowText}>+ {label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  entry: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.card, flexDirection: "row", alignItems: "center", gap: 12 },
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.offWhite },
  sub: { marginTop: 2, fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
  open: { fontFamily: fonts.semibold, color: colors.lime },
  makeDefault: { marginTop: 6, fontFamily: fonts.semibold, fontSize: 13, color: colors.lime, textDecorationLine: "underline" },
  remove: { fontFamily: fonts.semibold, fontSize: 13, color: "#ff9b85" },
  addRow: { height: 44, borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.fieldBorder, alignItems: "center", justifyContent: "center" },
  addRowText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.lime },
  addText: { fontFamily: fonts.bold, fontSize: 14, color: colors.lime },
});
