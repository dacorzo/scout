import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Close, FileIcon, LinkIcon, Pencil, Plus } from "@/components/icons";
import { MAX_PDF_BYTES, type Activity, type StepProps, type UploadedFile } from "@/components/register/draft";
import { Text } from "@/components/Text";
import { Field, FieldError, OutlineButton, PrimaryButton, SectionTitle, TextButton } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";

/** Opens the picker for one PDF and validates it. Returns the file, an error, or null (canceled). */
async function pickPdf(): Promise<UploadedFile | { error: string } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  if (!/\.pdf$/i.test(a.name) && a.mimeType !== "application/pdf") return { error: "Sube el archivo en PDF." };
  if ((a.size ?? 0) > MAX_PDF_BYTES) return { error: "El archivo pesa más de 5 MB. Prueba con una versión más ligera." };
  return { name: a.name, uri: a.uri, size: a.size ?? 0 };
}

/** Registro · 4 — Documentos. Everything optional except that "Terminar" saves what's there. */
export function Step4Docs({ draft, set, onNext, onSkip }: StepProps & { onSkip: () => void }) {
  const [cvError, setCvError] = useState<string | null>(null);
  const [letterError, setLetterError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | "new" | null>(null);

  const addCv = async () => {
    const f = await pickPdf();
    if (!f) return;
    if ("error" in f) return setCvError(f.error);
    setCvError(null);
    const cvs = [...draft.cvs.filter((c) => c.name !== f.name), f];
    set("cvs", cvs);
    if (!draft.defaultCv) set("defaultCv", f.name); // first CV becomes the default
  };
  const removeCv = (name: string) => {
    const cvs = draft.cvs.filter((c) => c.name !== name);
    set("cvs", cvs);
    if (draft.defaultCv === name) set("defaultCv", cvs[0]?.name ?? "");
  };
  const addLetter = async () => {
    const f = await pickPdf();
    if (!f) return;
    if ("error" in f) return setLetterError(f.error);
    setLetterError(null);
    set("letters", [...draft.letters.filter((c) => c.name !== f.name), f]);
  };

  const saveActivity = (a: Activity) => {
    const list = editing === "new" || editing === null ? [...draft.activities, a] : draft.activities.map((x, i) => (i === editing ? a : x));
    set("activities", list);
    setEditing(null);
  };

  return (
    <>
      <Text style={{ fontFamily: fonts.black, fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite }} accessibilityRole="header">
        Documentos
      </Text>

      {/* CV */}
      <View style={{ gap: 10 }}>
        <SectionTitle title="CV" aside="(PDF, máx. 5 MB)" />
        {draft.cvs.map((c) => (
          <FileRow
            key={c.name}
            file={c}
            isDefault={c.name === draft.defaultCv}
            onMakeDefault={() => set("defaultCv", c.name)}
            onRemove={() => removeCv(c.name)}
          />
        ))}
        {cvError && <FieldError>{cvError}</FieldError>}
        <OutlineButton title={draft.cvs.length ? "Subir otro CV" : "Subir CV"} icon={<Plus size={18} color={colors.offWhite} />} onPress={addCv} />
      </View>

      {/* Letters */}
      <View style={{ gap: 10 }}>
        <SectionTitle title="Cartas de recomendación" aside="(opcional)" />
        {draft.letters.map((l) => (
          <FileRow key={l.name} file={l} onRemove={() => set("letters", draft.letters.filter((x) => x.name !== l.name))} />
        ))}
        {letterError && <FieldError>{letterError}</FieldError>}
        <OutlineButton title="Subir PDF" icon={<Plus size={18} color={colors.offWhite} />} onPress={addLetter} />
      </View>

      {/* Portfolio */}
      <View>
        <SectionTitle title="Portafolio o LinkedIn" aside="(opcional)" />
        <Field
          placeholder="linkedin.com/in/tu-nombre"
          accessibilityLabel="Portafolio o LinkedIn"
          value={draft.portfolio}
          onChangeText={(v) => set("portfolio", v)}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="URL"
          left={<LinkIcon size={18} color={colors.textMuted} />}
        />
      </View>

      {/* Activities */}
      <View style={{ gap: 10 }}>
        <SectionTitle title="Actividades extracurriculares" aside="(opcional)" />
        {draft.activities.length === 0 && editing === null && (
          // Example of what a filled card looks like — not saved
          <View style={[cardStyle, { opacity: 0.7 }]} accessibilityLabel="Ejemplo de actividad">
            <Text variant="label" style={{ color: colors.textMuted, marginBottom: 6, fontSize: 10 }}>Ejemplo</Text>
            <ActivityBody a={{ title: "Presidente del club de finanzas", organization: "[Nombre de la organización]", description: "Organicé talleres mensuales sobre inversión para estudiantes y coordiné un equipo de 6 personas." }} />
          </View>
        )}
        {draft.activities.map((a, i) =>
          editing === i ? (
            <ActivityForm key={i} initial={a} onSave={saveActivity} onCancel={() => setEditing(null)} onDelete={() => { set("activities", draft.activities.filter((_, j) => j !== i)); setEditing(null); }} />
          ) : (
            <View key={i} style={cardStyle}>
              <ActivityBody a={a} />
              <Pressable onPress={() => setEditing(i)} accessibilityRole="button" accessibilityLabel={`Editar ${a.title}`} hitSlop={8} style={{ position: "absolute", top: 12, right: 12, padding: 4 }}>
                {({ pressed }) => <Pencil size={16} color={pressed ? colors.lime : colors.textMuted} />}
              </Pressable>
            </View>
          ),
        )}
        {editing === "new" ? (
          <ActivityForm onSave={saveActivity} onCancel={() => setEditing(null)} />
        ) : (
          <OutlineButton title="Agregar" icon={<Plus size={18} color={colors.offWhite} />} onPress={() => setEditing("new")} />
        )}
      </View>

      <View style={{ gap: 6 }}>
        <PrimaryButton title="Terminar" onPress={onNext} />
        <Pressable onPress={onSkip} accessibilityRole="button" style={{ height: 48, alignItems: "center", justifyContent: "center" }}>
          {({ pressed }) => <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: pressed ? colors.lime : colors.offWhite }}>Saltar por ahora</Text>}
        </Pressable>
      </View>
    </>
  );
}

const cardStyle = { padding: 16, borderWidth: 1.5, borderColor: colors.fieldBorder, borderRadius: 16, backgroundColor: colors.fieldBg } as const;

function ActivityBody({ a }: { a: Activity }) {
  return (
    <View style={{ paddingRight: 24 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.offWhite }}>{a.title}</Text>
      {!!a.organization && <Text style={{ fontSize: 14, color: colors.lime, marginTop: 2 }}>{a.organization}</Text>}
      {!!a.description && <Text style={{ fontSize: 14, lineHeight: 20, color: colors.bodyOnForest, marginTop: 6 }}>{a.description}</Text>}
    </View>
  );
}

function ActivityForm({ initial, onSave, onCancel, onDelete }: { initial?: Activity; onSave: (a: Activity) => void; onCancel: () => void; onDelete?: () => void }) {
  const [a, setA] = useState<Activity>(initial ?? { title: "", organization: "", description: "" });
  return (
    <View style={[cardStyle, { gap: 10 }]}>
      <Field placeholder="Cargo o actividad" accessibilityLabel="Cargo o actividad" value={a.title} onChangeText={(v) => setA({ ...a, title: v })} autoFocus={!initial} />
      <Field placeholder="Organización" accessibilityLabel="Organización" value={a.organization} onChangeText={(v) => setA({ ...a, organization: v })} />
      <Field
        placeholder="¿Qué hiciste? Una o dos frases."
        accessibilityLabel="Descripción"
        value={a.description}
        onChangeText={(v) => setA({ ...a, description: v })}
        multiline
        style={{ height: 96, paddingTop: 14, textAlignVertical: "top" }}
        height={96}
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
        {onDelete ? <TextButton title="Eliminar" color={colors.error} onPress={onDelete} /> : <View />}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <TextButton title="Cancelar" color={colors.textMuted} onPress={onCancel} />
          <PrimaryButton title="Guardar" height={40} disabled={!a.title.trim()} onPress={() => onSave({ ...a, title: a.title.trim(), organization: a.organization.trim(), description: a.description.trim() })} style={{ paddingHorizontal: 20 }} />
        </View>
      </View>
    </View>
  );
}

function FileRow({ file, isDefault, onMakeDefault, onRemove }: { file: UploadedFile; isDefault?: boolean; onMakeDefault?: () => void; onRemove: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingLeft: 14, paddingRight: 4, borderWidth: 1.5, borderColor: colors.fieldBorder, borderRadius: 12, backgroundColor: colors.fieldBg }}>
      <FileIcon size={20} color={colors.lime} />
      <View style={{ flex: 1, minWidth: 0, gap: 4, alignItems: "flex-start" }}>
        <Text numberOfLines={1} ellipsizeMode="middle" style={{ fontSize: 15, color: colors.offWhite, alignSelf: "stretch" }}>{file.name}</Text>
        {isDefault ? (
          <View style={{ height: 20, paddingHorizontal: 8, borderRadius: 10, backgroundColor: colors.lime, justifyContent: "center" }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: colors.ink }}>predeterminado</Text>
          </View>
        ) : onMakeDefault ? (
          <TextButton title="Hacer predeterminado" color={colors.textMuted} onPress={onMakeDefault} />
        ) : null}
      </View>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Quitar ${file.name}`} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        {({ pressed }) => <Close size={18} color={pressed ? colors.lime : colors.textMuted} />}
      </Pressable>
    </View>
  );
}
