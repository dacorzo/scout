import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Plus } from "@/components/icons";
import { Field, Tag, Wrap, normalize } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";
import { searchCatalog } from "@/lib/live";

// Si no hay sesión o falla la búsqueda: las ciudades más comunes, para no dejar la lista vacía
const RESPALDO = [
  { nombre: "Ciudad de México", detalle: "Ciudad de México" },
  { nombre: "Guadalajara", detalle: "Jalisco" },
  { nombre: "Monterrey", detalle: "Nuevo León" },
  { nombre: "Puebla", detalle: "Puebla" },
  { nombre: "Querétaro", detalle: "Querétaro" },
  { nombre: "Mérida", detalle: "Yucatán" },
];

/**
 * Ciudades donde le gustaría trabajar: buscador con lista desplegable del catálogo del backend (como el de la
 * web del reclutador). Se pueden elegir varias seguidas: la lista sigue abierta y quita las ya elegidas.
 */
export function CityPicker({ value, onChange, height = 52, placeholder = "Busca una ciudad" }: { value: string[]; onChange: (v: string[]) => void; height?: number; placeholder?: string }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<{ nombre: string; detalle?: string }[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const t = setTimeout(() => {
      setBusy(true);
      searchCatalog("ciudades", text)
        .then((r) => alive && setItems(r))
        .catch(() => alive && setItems(RESPALDO.filter((c) => normalize(c.nombre).includes(normalize(text)))))
        .finally(() => alive && setBusy(false));
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [text, open]);

  const shown = items.filter((c) => !value.some((v) => normalize(v) === normalize(c.nombre))).slice(0, 8);
  const pick = (nombre: string) => {
    onChange([...value, nombre]);
    setText("");
  };

  return (
    <View>
      <Field
        height={height}
        placeholder={placeholder}
        accessibilityLabel="Busca una ciudad donde te gustaría trabajar"
        value={text}
        onChangeText={(v) => {
          setText(v);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onSubmitEditing={() => {
          const igual = shown.find((c) => normalize(c.nombre) === normalize(text));
          if (igual) pick(igual.nombre);
        }}
        submitBehavior="submit"
        returnKeyType="done"
        autoCapitalize="words"
        autoCorrect={false}
      />
      {open && (
        <View accessibilityRole="list" style={styles.list}>
          {busy && !shown.length ? (
            <View style={styles.row}>
              <ActivityIndicator size="small" color={colors.textMuted} />
              <Text style={styles.muted}>Buscando…</Text>
            </View>
          ) : shown.length === 0 ? (
            <View style={styles.row}>
              <Text style={styles.muted}>{text.trim() ? `No encontramos «${text.trim()}».` : "Escribe para buscar."}</Text>
            </View>
          ) : (
            shown.map((c) => (
              <Pressable
                key={c.nombre}
                onPress={() => pick(c.nombre)}
                accessibilityRole="button"
                accessibilityLabel={`Agregar ${c.nombre}${c.detalle && c.detalle !== c.nombre ? `, ${c.detalle}` : ""}`}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Text style={styles.name} numberOfLines={1}>
                  {c.nombre}
                  {c.detalle && c.detalle !== c.nombre ? <Text style={styles.detail}>  {c.detalle}</Text> : null}
                </Text>
                <Plus size={16} color={colors.textMuted} />
              </Pressable>
            ))
          )}
        </View>
      )}
      {value.length > 0 && (
        <View style={{ marginTop: 12 }}>
          <Wrap>{value.map((c) => <Tag key={c} label={c} onRemove={() => onChange(value.filter((x) => x !== c))} />)}</Wrap>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1.5, borderColor: colors.fieldBorder, borderRadius: 12, backgroundColor: colors.fieldBg, marginTop: 6, paddingVertical: 6 },
  row: { minHeight: 44, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  pressed: { backgroundColor: "rgba(171,235,104,0.10)" },
  name: { flex: 1, fontSize: 15, fontFamily: fonts.regular, color: colors.offWhite },
  detail: { fontSize: 13, color: colors.textMuted },
  muted: { fontSize: 14, fontFamily: fonts.regular, color: colors.textMuted },
});
