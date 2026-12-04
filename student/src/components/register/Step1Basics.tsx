import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Calendar, ChevronDown, Person, Search } from "@/components/icons";
import { CAREERS, CITIES, SEMESTERS, UNIVERSITIES, monthOptions, type StepProps } from "@/components/register/draft";
import { Text } from "@/components/Text";
import { Field, FieldLabel, OptionSheet, PrimaryButton, SelectField, Suggestions, normalize } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";

type Sheet = "city" | "semester" | "graduation" | null;
const GRADUATION = monthOptions(72); // up to 6 years out

/** Registro · 1 — Datos básicos ("Cuéntanos de ti"). */
export function Step1Basics({ draft, set, onNext }: StepProps) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [uniFocused, setUniFocused] = useState(false);
  const [majorFocused, setMajorFocused] = useState(false);

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!res.canceled && res.assets[0]) set("photoUri", res.assets[0].uri);
  };

  const uniQuery = normalize(draft.university);
  const majorQuery = normalize(draft.major);
  const majorMatches = CAREERS.filter((c) => normalize(c).includes(majorQuery) && c !== draft.major).slice(0, 6);
  const uniMatches = UNIVERSITIES.filter((u) => normalize(u).includes(uniQuery) && u !== draft.university).slice(0, 6);

  return (
    <>
      <Text style={{ fontFamily: fonts.black, fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite }} accessibilityRole="header">
        Cuéntanos de ti
      </Text>

      {/* Photo (optional) */}
      <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel={draft.photoUri ? "Cambiar foto" : "Agregar foto (opcional)"} style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        {({ pressed }) => (
          <>
            <View style={{ width: 88, height: 88, borderRadius: 44, borderWidth: 1.5, borderStyle: draft.photoUri ? "solid" : "dashed", borderColor: pressed ? colors.lime : colors.fieldBorder, backgroundColor: colors.fieldBg, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {draft.photoUri ? <Image source={{ uri: draft.photoUri }} style={{ width: 88, height: 88 }} /> : <Person size={30} color={pressed ? colors.lime : colors.textMuted} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: colors.lime }}>{draft.photoUri ? "Cambiar foto" : "＋ Foto (opcional)"}</Text>
              <Text variant="small" style={{ color: colors.textMuted, marginTop: 2 }}>Ayuda a los empleadores a ponerle cara a tu perfil.</Text>
            </View>
          </>
        )}
      </Pressable>

      <View>
        <FieldLabel>Nombre completo</FieldLabel>
        <Field placeholder="Ej. Ana García Ramírez" accessibilityLabel="Nombre completo" value={draft.name} onChangeText={(v) => set("name", v)} autoComplete="name" textContentType="name" autoCapitalize="words" />
      </View>

      <View>
        <FieldLabel>Ciudad</FieldLabel>
        <SelectField accessibilityLabel="Ciudad" placeholder="Selecciona tu ciudad" value={draft.city} onPress={() => setSheet("city")} />
      </View>

      <View>
        <FieldLabel>Universidad</FieldLabel>
        <Field
          placeholder="Busca tu universidad"
          accessibilityLabel="Universidad"
          value={draft.university}
          onChangeText={(v) => set("university", v)}
          onFocus={() => setUniFocused(true)}
          onBlur={() => setTimeout(() => setUniFocused(false), 150)}
          left={<Search size={18} color={colors.textMuted} />}
          right={<ChevronDown size={18} color={colors.textMuted} />}
          autoCorrect={false}
        />
        {uniFocused && <Suggestions items={uniMatches} onPick={(u) => set("university", u)} />}
      </View>

      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <FieldLabel>Carrera</FieldLabel>
          <Field
            placeholder="Ej. Ciencia de Datos"
            accessibilityLabel="Carrera"
            value={draft.major}
            onChangeText={(v) => set("major", v)}
            onFocus={() => setMajorFocused(true)}
            onBlur={() => setTimeout(() => setMajorFocused(false), 150)}
            autoCapitalize="sentences"
            autoCorrect={false}
          />
          {majorFocused && <Suggestions items={majorMatches} onPick={(c) => set("major", c)} />}
        </View>
        <View style={{ width: 132 }}>
          <FieldLabel>Semestre actual</FieldLabel>
          <SelectField accessibilityLabel="Semestre actual" placeholder="—" value={draft.semester} onPress={() => setSheet("semester")} />
        </View>
      </View>

      <View>
        <FieldLabel>Fecha esperada de graduación</FieldLabel>
        <SelectField accessibilityLabel="Fecha esperada de graduación" placeholder="Mes y año" value={draft.graduation} onPress={() => setSheet("graduation")} icon={<Calendar size={18} color={colors.textMuted} />} />
      </View>

      <PrimaryButton title="Siguiente" onPress={onNext} />

      <OptionSheet visible={sheet === "city"} title="Ciudad" options={CITIES} value={draft.city} onSelect={(v) => set("city", v)} onClose={() => setSheet(null)} />
      <OptionSheet visible={sheet === "semester"} title="Semestre actual" options={SEMESTERS} value={draft.semester} onSelect={(v) => set("semester", v)} onClose={() => setSheet(null)} />
      <OptionSheet visible={sheet === "graduation"} title="Fecha esperada de graduación" options={GRADUATION} value={draft.graduation} onSelect={(v) => set("graduation", v)} onClose={() => setSheet(null)} />
    </>
  );
}
