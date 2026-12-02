import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";

import { BottomSheet } from "@/components/BottomSheet";
import { colors, fonts } from "@/constants/theme";
import { CAREERS, CITIES, MODALITIES, NO_FILTERS, filterJobs, money, type Filters, type Job } from "@/lib/jobs";

const PAY_MAX = 16000;
const PAY_STEP = 1000;

/**
 * Filtros sheet. Edits a draft; "Ver N vacantes" applies it (the screen then restarts the deck).
 * Mount it with a `key` that changes on open so the draft starts from the applied filters.
 */
export function FiltersSheet({ open, onClose, jobs, applied, onApply }: { open: boolean; onClose: () => void; jobs: Job[]; applied: Filters; onApply: (f: Filters) => void }) {
  const [draft, setDraft] = useState<Filters>(applied);
  const count = filterJobs(jobs, draft).length;
  const toggle = (key: "mod" | "city" | "career", v: string) =>
    setDraft((f) => ({ ...f, [key]: f[key].includes(v) ? f[key].filter((x) => x !== v) : [...f[key], v] }));

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      label="Filtros"
      footer={
        <Pressable
          onPress={() => onApply(draft)}
          disabled={count === 0}
          accessibilityRole="button"
          accessibilityState={{ disabled: count === 0 }}
          style={({ pressed }) => [styles.cta, { backgroundColor: pressed ? colors.limeHover : colors.lime }, count === 0 && { opacity: 0.5 }]}
        >
          <Text style={styles.ctaText}>{count ? `Ver ${count} ${count === 1 ? "vacante" : "vacantes"}` : "Sin vacantes con estos filtros"}</Text>
        </Pressable>
      }
    >
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">Filtros</Text>
        <Pressable onPress={() => setDraft(NO_FILTERS)} accessibilityRole="button" hitSlop={8}>
          {({ pressed }) => <Text style={[styles.clear, pressed && { textDecorationLine: "underline" }]}>Limpiar</Text>}
        </Pressable>
      </View>

      <Group label="Modalidad" options={MODALITIES} selected={draft.mod} onToggle={(v) => toggle("mod", v)} />
      <Group label="Ciudad" options={CITIES} selected={draft.city} onToggle={(v) => toggle("city", v)} />
      <Group label="Carrera" options={CAREERS} selected={draft.career} onToggle={(v) => toggle("career", v)} />

      <View style={styles.group}>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
          <Text style={styles.groupLabel}>Sueldo mínimo</Text>
          <Text style={styles.pay}>{draft.min ? money(draft.min) : "Cualquiera"}</Text>
        </View>
        <PaySlider value={draft.min} onChange={(min) => setDraft((f) => ({ ...f, min }))} />
      </View>
    </BottomSheet>
  );
}

function Group({ label, options, selected, onToggle }: { label: string; options: readonly string[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupLabel}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = selected.includes(o);
          return (
            <Pressable
              key={o}
              onPress={() => onToggle(o)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              aria-pressed={on}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** 0–16,000 in steps of 1,000 (the web's <input type=range>, drawn by hand). */
function PaySlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [w, setW] = useState(0);
  const THUMB = 26;
  const setFromX = (x: number) => {
    if (!w) return;
    const ratio = Math.min(1, Math.max(0, (x - THUMB / 2) / (w - THUMB)));
    const v = Math.round((ratio * PAY_MAX) / PAY_STEP) * PAY_STEP;
    if (v !== value) onChange(v);
  };
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (e) => setFromX(e.x),
    onUpdate: (e) => setFromX(e.x),
  });
  const left = (value / PAY_MAX) * Math.max(0, w - THUMB);

  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ height: 36, justifyContent: "center" }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Sueldo mínimo"
        accessibilityValue={{ min: 0, max: PAY_MAX, now: value, text: value ? `${money(value)} pesos` : "Cualquiera" }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          const step = e.nativeEvent.actionName === "increment" ? PAY_STEP : -PAY_STEP;
          onChange(Math.min(PAY_MAX, Math.max(0, value + step)));
        }}
      >
        <View style={[styles.track, { marginHorizontal: THUMB / 2 }]}>
          <View style={[styles.fill, { width: left }]} />
        </View>
        <View style={[styles.thumb, { left, width: THUMB, height: THUMB, borderRadius: THUMB / 2 }]} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 6 },
  title: { fontFamily: fonts.black, fontSize: 26, letterSpacing: -0.78, color: colors.offWhite },
  clear: { fontFamily: fonts.bold, fontSize: 14, color: colors.lime },
  group: { marginTop: 20, gap: 12 },
  groupLabel: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.78, textTransform: "uppercase", color: colors.textMuted },
  chip: { height: 42, paddingHorizontal: 16, borderRadius: 21, borderWidth: 1.5, borderColor: colors.cardRaised, justifyContent: "center" },
  chipOn: { borderColor: colors.lime, backgroundColor: colors.lime },
  chipText: { fontFamily: fonts.regular, fontSize: 15, color: colors.offWhite },
  chipTextOn: { fontFamily: fonts.bold, color: colors.ink },
  pay: { fontFamily: fonts.black, fontSize: 20, color: colors.lime },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.cardRaised, overflow: "hidden" },
  fill: { height: 6, backgroundColor: colors.lime },
  thumb: { position: "absolute", backgroundColor: colors.lime, borderWidth: 3, borderColor: colors.forest },
  cta: { height: 56, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  ctaText: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
});
