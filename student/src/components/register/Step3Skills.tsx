import { useRef, useState, type RefObject } from "react";
import { View, type TextInputInstance } from "react-native";

import { Search } from "@/components/icons";
import { MIN_SKILLS, SOFT_POOL, TECH_POOL, type StepProps } from "@/components/register/draft";
import { Text } from "@/components/Text";
import { Field, PrimaryButton, Suggestions, Tag, TextButton, Wrap, normalize } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";

/** Registro · 3 — Habilidades. Both sections need at least 3 before "Siguiente" unlocks. */
export function Step3Skills({ draft, set, onNext }: StepProps) {
  const techRef = useRef<TextInputInstance>(null);
  const softRef = useRef<TextInputInstance>(null);
  const lastRef = useRef<RefObject<TextInputInstance | null>>(techRef);
  const ready = draft.tech.length >= MIN_SKILLS && draft.soft.length >= MIN_SKILLS;

  return (
    <>
      <Text style={{ fontFamily: fonts.black, fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite }} accessibilityRole="header">
        Tus habilidades
      </Text>

      <SkillPicker
        title="Técnicas"
        placeholder="Busca: Python, Figma, Excel…"
        pool={TECH_POOL}
        selected={draft.tech}
        onChange={(v) => set("tech", v)}
        inputRef={techRef}
        onFocus={() => (lastRef.current = techRef)}
      />
      <SkillPicker
        title="Blandas"
        placeholder="Busca: liderazgo, comunicación…"
        pool={SOFT_POOL}
        selected={draft.soft}
        onChange={(v) => set("soft", v)}
        inputRef={softRef}
        onFocus={() => (lastRef.current = softRef)}
      />

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
        <Text style={{ fontSize: 14, color: colors.textMuted }}>¿No encuentras una? </Text>
        <TextButton title="Propón una nueva" onPress={() => lastRef.current.current?.focus()} />
      </View>

      <PrimaryButton title="Siguiente" disabled={!ready} onPress={onNext} />
    </>
  );
}

function SkillPicker({
  title,
  placeholder,
  pool,
  selected,
  onChange,
  inputRef,
  onFocus,
}: {
  title: string;
  placeholder: string;
  pool: string[];
  selected: string[];
  onChange: (v: string[]) => void;
  inputRef: RefObject<TextInputInstance | null>;
  onFocus: () => void;
}) {
  const [q, setQ] = useState("");
  const query = normalize(q);
  const has = (s: string) => selected.some((x) => normalize(x) === normalize(s));
  const matches = query ? pool.filter((s) => normalize(s).includes(query) && !has(s)).slice(0, 5) : [];
  const exact = pool.some((s) => normalize(s) === query) || has(q);
  const custom = query && !exact ? q.trim() : undefined;
  const done = selected.length >= MIN_SKILLS;

  const add = (s: string) => {
    // Use the catalog spelling when it matches ("python" → "Python")
    const canonical = pool.find((p) => normalize(p) === normalize(s)) ?? s.trim();
    if (canonical && !has(canonical)) onChange([...selected, canonical]);
    setQ("");
  };

  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
        <Text style={{ fontSize: 15, color: colors.offWhite }}>
          {title} <Text style={{ fontSize: 15, color: colors.textMuted }}>(mínimo {MIN_SKILLS})</Text>
        </Text>
        <Text variant="small" accessibilityLabel={`${selected.length} de ${MIN_SKILLS}`} style={{ color: done ? colors.lime : colors.textMuted, fontFamily: done ? fonts.semibold : fonts.regular }}>
          {Math.min(selected.length, MIN_SKILLS)}/{MIN_SKILLS}
        </Text>
      </View>
      <Field
        ref={inputRef}
        placeholder={placeholder}
        accessibilityLabel={`Buscar habilidades ${title.toLowerCase()}`}
        value={q}
        onChangeText={setQ}
        onFocus={onFocus}
        onSubmitEditing={() => (matches[0] ? add(matches[0]) : custom && add(custom))}
        submitBehavior="submit"
        returnKeyType="done"
        autoCorrect={false}
        left={<Search size={18} color={colors.textMuted} />}
      />
      {query.length > 0 && <Suggestions items={matches} onPick={add} custom={custom} onCustom={() => custom && add(custom)} />}
      {selected.length > 0 && (
        <View style={{ marginTop: 12 }}>
          <Wrap>{selected.map((s) => <Tag key={s} label={s} onRemove={() => onChange(selected.filter((x) => x !== s))} />)}</Wrap>
        </View>
      )}
    </View>
  );
}
