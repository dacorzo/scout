import { useState } from "react";
import { Pressable, View } from "react-native";

import { Calendar, Plus } from "@/components/icons";
import { AREAS, HOURS, JOB_TYPES, MAX_AREAS, WORK_MODES, monthOptions, type StepProps } from "@/components/register/draft";
import { Text } from "@/components/Text";
import { Chip, Field, FieldLabel, OptionSheet, PrimaryButton, SectionTitle, SelectField, Tag, Wrap, normalize } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";

const AVAILABLE = monthOptions(24);
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Registro · 2 — Intereses y preferencias ("¿Qué estás buscando?"). */
export function Step2Prefs({ draft, set, onNext }: StepProps) {
  const [sheet, setSheet] = useState<"hours" | "available" | null>(null);
  const [cityDraft, setCityDraft] = useState("");
  const areasFull = draft.areas.length >= MAX_AREAS;

  const addCity = () => {
    const c = cityDraft.trim();
    if (!c) return;
    if (!draft.cities.some((x) => normalize(x) === normalize(c))) set("cities", [...draft.cities, c]);
    setCityDraft("");
  };

  return (
    <>
      <Text style={{ fontFamily: fonts.black, fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite }} accessibilityRole="header">
        ¿Qué estás buscando?
      </Text>

      <View>
        <SectionTitle title="Áreas que te interesan" aside={`(hasta ${MAX_AREAS})`} />
        <Wrap>
          {AREAS.map((a) => {
            const on = draft.areas.includes(a);
            return <Chip key={a} label={a} selected={on} disabled={areasFull && !on} onPress={() => set("areas", toggle(draft.areas, a))} />;
          })}
        </Wrap>
      </View>

      <View>
        <SectionTitle title="Tipo de puesto" />
        <Wrap>
          {JOB_TYPES.map((t) => (
            <Chip key={t.value} label={t.label} selected={draft.jobTypes.includes(t.value)} onPress={() => set("jobTypes", toggle(draft.jobTypes, t.value))} />
          ))}
        </Wrap>
      </View>

      <View>
        <SectionTitle title="Modalidad" />
        <Wrap>
          {WORK_MODES.map((m) => (
            <Chip key={m.value} label={m.label} selected={draft.workModes.includes(m.value)} onPress={() => set("workModes", toggle(draft.workModes, m.value))} />
          ))}
        </Wrap>
      </View>

      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <FieldLabel>Horas por semana</FieldLabel>
          <SelectField accessibilityLabel="Horas por semana" placeholder="Elige" value={draft.hours} onPress={() => setSheet("hours")} />
        </View>
        <View style={{ flex: 1 }}>
          <FieldLabel>Disponible desde</FieldLabel>
          <SelectField accessibilityLabel="Disponible desde" placeholder="Mes" value={draft.availableFrom} onPress={() => setSheet("available")} icon={<Calendar size={18} color={colors.textMuted} />} />
        </View>
      </View>

      <View>
        <SectionTitle title="Ciudades" aside="(donde te gustaría trabajar)" />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Field
            containerStyle={{ flex: 1 }}
            placeholder="Escribe una ciudad"
            accessibilityLabel="Ciudad donde te gustaría trabajar"
            value={cityDraft}
            onChangeText={setCityDraft}
            onSubmitEditing={addCity}
            submitBehavior="submit"
            returnKeyType="done"
            autoCapitalize="words"
          />
          <Pressable
            onPress={addCity}
            accessibilityRole="button"
            accessibilityLabel="Agregar ciudad"
            style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 12, borderWidth: 1.5, borderColor: colors.lime, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? "rgba(171,235,104,0.12)" : "transparent" })}
          >
            <Plus size={20} color={colors.lime} />
          </Pressable>
        </View>
        {draft.cities.length > 0 && (
          <View style={{ marginTop: 12 }}>
            <Wrap>{draft.cities.map((c) => <Tag key={c} label={c} onRemove={() => set("cities", draft.cities.filter((x) => x !== c))} />)}</Wrap>
          </View>
        )}
      </View>

      <View>
        <SectionTitle title="Sueldo mínimo" aside="(MXN al mes, opcional)" />
        <Field
          placeholder="Ej. 8000"
          accessibilityLabel="Sueldo mínimo que buscas, en pesos al mes"
          keyboardType="number-pad"
          value={draft.salary}
          onChangeText={(v) => set("salary", v.replace(/\D/g, "").slice(0, 7))}
          returnKeyType="done"
        />
      </View>

      <PrimaryButton title="Siguiente" onPress={onNext} />

      <OptionSheet visible={sheet === "hours"} title="Horas por semana" options={HOURS} value={draft.hours} onSelect={(v) => set("hours", v)} onClose={() => setSheet(null)} />
      <OptionSheet visible={sheet === "available"} title="Disponible desde" options={AVAILABLE} value={draft.availableFrom} onSelect={(v) => set("availableFrom", v)} onClose={() => setSheet(null)} />
    </>
  );
}
