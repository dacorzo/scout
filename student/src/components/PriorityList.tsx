import { useEffect } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { colors, fonts } from "@/constants/theme";
import { levantar, tic } from "@/lib/haptics";
import { PRIORIDADES, type Prioridad } from "@/lib/priorities";

const ROW_H = 56;
const GAP = 8;
const STEP = ROW_H + GAP;
const SETTLE = { duration: 200 };

type Lugares = Record<string, number>;
const lugaresDe = (order: string[]): Lugares => Object.fromEntries(order.map((k, i) => [k, i]));

/**
 * «¿Qué te importa más?»: las preferencias del match en orden. Se arrastra cada fila desde su asa
 * (mantener presionado un momento, para no pelear con el scroll). Con lector de pantalla: acciones
 * «Subir» y «Bajar» en cada fila.
 *
 * El lugar de cada fila vive en `lugares` (del lado de las animaciones): mientras arrastras, las demás se
 * hacen a un lado en vivo; al soltar, la fila se acomoda desde donde la dejaste y luego se avisa el orden.
 * Vibra al levantar, en cada cambio de lugar y al soltar.
 */
export function PriorityList({ order, onChange }: { order: Prioridad[]; onChange: (next: Prioridad[]) => void }) {
  const lugares = useSharedValue<Lugares>(lugaresDe(order));
  const active = useSharedValue<string | null>(null); // la fila que se arrastra
  const dragY = useSharedValue(0); // su «top» mientras se arrastra

  // Si el orden cambia desde afuera (accesibilidad, otra pantalla), las filas van a su lugar.
  // Por la clave (no por el arreglo): los padres lo arman de nuevo en cada render. Nunca a media arrastrada.
  const clave = order.join();
  useEffect(() => {
    if (active.get() === null) lugares.set(lugaresDe(clave ? clave.split(",") : []));
  }, [clave, lugares, active]);

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= order.length) return;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  const commit = (l: Lugares) => {
    const next = [...order].sort((a, b) => l[a] - l[b]);
    if (next.some((k, i) => k !== order[i])) onChange(next);
  };

  return (
    <View style={{ height: order.length * STEP - GAP }}>
      {order.map((key, i) => (
        <Row key={key} prioridad={key} index={i} count={order.length} lugares={lugares} active={active} dragY={dragY} onMove={move} onCommit={commit} />
      ))}
    </View>
  );
}

function Row({ prioridad, index, count, lugares, active, dragY, onMove, onCommit }: {
  prioridad: Prioridad;
  index: number;
  count: number;
  lugares: SharedValue<Lugares>;
  active: SharedValue<string | null>;
  dragY: SharedValue<number>;
  onMove: (from: number, to: number) => void;
  onCommit: (l: Lugares) => void;
}) {
  const info = PRIORIDADES.find((p) => p.key === prioridad)!;
  const start = useSharedValue(0);

  const pan = usePanGesture({
    activateAfterLongPress: 180,
    onActivate: () => {
      "worklet";
      start.set(lugares.get()[prioridad] * STEP);
      dragY.set(start.get());
      active.set(prioridad);
      scheduleOnRN(levantar);
    },
    onUpdate: (e) => {
      "worklet";
      if (active.get() !== prioridad) return;
      // Sin salirse de la lista
      const y = Math.min(Math.max(start.get() + e.translationY, 0), (count - 1) * STEP);
      dragY.set(y);
      const l = lugares.get();
      const from = l[prioridad];
      const to = Math.min(Math.max(Math.round(y / STEP), 0), count - 1);
      if (to === from) return;
      // Las de en medio se recorren un lugar hacia donde quedó el hueco
      const next: Lugares = {};
      for (const k in l) {
        const p = l[k];
        if (k === prioridad) next[k] = to;
        else if (from < to && p > from && p <= to) next[k] = p - 1;
        else if (to < from && p >= to && p < from) next[k] = p + 1;
        else next[k] = p;
      }
      lugares.set(next);
      scheduleOnRN(tic);
    },
    onFinalize: () => {
      "worklet";
      if (active.get() !== prioridad) return;
      active.set(null); // se acomoda (withTiming) desde donde la soltaste hasta su lugar
      scheduleOnRN(levantar);
      scheduleOnRN(onCommit, lugares.get());
    },
  });

  const style = useAnimatedStyle(() => {
    const arrastrando = active.get() === prioridad;
    const slot = (lugares.get()[prioridad] ?? index) * STEP;
    return {
      top: arrastrando ? dragY.get() : withTiming(slot, SETTLE),
      zIndex: arrastrando ? 2 : 1,
      transform: [{ scale: withTiming(arrastrando ? 1.02 : 1, { duration: 120 }) }],
      opacity: arrastrando ? 0.96 : 1,
    };
  });

  return (
    <Animated.View
      style={[styles.row, style]}
      accessible
      accessibilityLabel={`${index + 1}. ${info.label}. ${info.hint}`}
      accessibilityHint="Mantén presionada el asa y arrastra para cambiar su lugar"
      accessibilityActions={[
        ...(index > 0 ? [{ name: "increment", label: "Subir" }] : []),
        ...(index < count - 1 ? [{ name: "decrement", label: "Bajar" }] : []),
      ]}
      onAccessibilityAction={(e) => onMove(index, e.nativeEvent.actionName === "increment" ? index - 1 : index + 1)}
    >
      <Text style={styles.rank}>{index + 1}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.label} numberOfLines={1}>{info.label}</Text>
        <Text style={styles.hint} numberOfLines={1}>{info.hint}</Text>
      </View>
      <GestureDetector gesture={pan}>
        <View style={styles.handle} hitSlop={8} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width={14} height={20} viewBox="0 0 14 20">
            {[4, 10, 16].map((y) => [3, 11].map((x) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} fill={colors.textMuted} />))}
          </Svg>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: "absolute",
    left: 0,
    right: 0,
    height: ROW_H,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 14,
    borderRadius: 14,
    backgroundColor: colors.forestField,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  rank: { width: 22, fontFamily: fonts.black, fontSize: 18, color: colors.lime, textAlign: "center" },
  label: { fontFamily: fonts.semibold, fontSize: 15, color: colors.offWhite },
  hint: { marginTop: 2, fontFamily: fonts.light, fontSize: 12, color: colors.textMuted },
  handle: { width: 48, height: ROW_H, alignItems: "center", justifyContent: "center" },
  switchRow: { marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  switchLabel: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.offWhite },
});

/**
 * «No me importa si una vacante no muestra el sueldo» (`ignora_sueldo_no_divulgado`). Sólo se muestra si el
 * sueldo está entre sus preferencias. Encendido: en las vacantes con sueldo oculto, el sueldo no cuenta.
 */
export function HiddenPaySwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  // TODO(decisión 2.3): ¿mostrar una insignia «Sueldo no divulgado» en esas vacantes a quien lo ignora?
  return (
    <View style={styles.switchRow}>
      <Text style={styles.switchLabel} onPress={() => onChange(!value)}>No me importa si una vacante no muestra el sueldo</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel="No me importa si una vacante no muestra el sueldo"
        trackColor={{ false: "rgba(245,245,240,0.22)", true: colors.lime }}
        thumbColor={value ? colors.forest : colors.offWhite}
        ios_backgroundColor="rgba(245,245,240,0.22)"
      />
    </View>
  );
}
