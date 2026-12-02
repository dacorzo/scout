import { forwardRef, useState, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppleLogo, Check, ChevronDown, ChevronLeft, Close, GoogleLogo, Plus } from "@/components/icons";
import { Text } from "@/components/Text";
import { colors, fonts } from "@/constants/theme";

/** Requires a TLD of 2+ letters: rejects "ana@escuela" and "ana@escuela.c" (same rule as the web). */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ─── Back button ─────────────────────────────────────────────────────────────
export function BackButton({ onPress, label = "Regresar" }: { onPress: () => void; label?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.back, pressed && { borderColor: colors.lime }]}
    >
      {({ pressed }) => <ChevronLeft size={20} color={pressed ? colors.lime : colors.offWhite} />}
    </Pressable>
  );
}

// ─── Fields ──────────────────────────────────────────────────────────────────
export function FieldLabel({ children, nativeID }: { children: ReactNode; nativeID?: string }) {
  return (
    <Text variant="small" nativeID={nativeID} style={styles.label}>
      {children}
    </Text>
  );
}

type FieldProps = TextInputProps & {
  height?: number;
  left?: ReactNode; // icon inside, left
  right?: ReactNode; // control inside, right (e.g. eye toggle)
  invalid?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
};

/** Text input with the green field style; border turns lime on focus, salmon when invalid. */
export const Field = forwardRef<TextInputInstance, FieldProps>(function Field(
  { height = 52, left, right, invalid, containerStyle, style, onFocus, onBlur, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={containerStyle}>
      <TextInput
        ref={ref}
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.lime}
        cursorColor={colors.lime}
        keyboardAppearance="dark"
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.field,
          { height, paddingLeft: left ? 44 : 16, paddingRight: right ? 52 : 16 },
          focused && { borderColor: colors.lime },
          invalid && !focused && { borderColor: colors.error },
          style,
        ]}
        {...rest}
      />
      {left && <View pointerEvents="none" style={[styles.fieldIcon, { left: 16, height }]}>{left}</View>}
      {right && <View style={[styles.fieldRight, { height }]}>{right}</View>}
    </View>
  );
});

export function FieldError({ children }: { children: ReactNode }) {
  return (
    <Text variant="small" accessibilityRole="alert" style={{ color: colors.error, marginTop: 6 }}>
      {children}
    </Text>
  );
}

/** Looks like a field, opens an OptionSheet. Placeholder text when empty. */
export function SelectField({
  value,
  placeholder,
  onPress,
  accessibilityLabel,
  icon,
  style,
}: {
  value?: string;
  placeholder: string;
  onPress: () => void;
  accessibilityLabel: string;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel}: ${value || "sin elegir"}`}
      style={({ pressed }) => [styles.field, styles.select, style, pressed && { borderColor: colors.lime }]}
    >
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, color: value ? colors.offWhite : colors.placeholder }}>
        {value || placeholder}
      </Text>
      {icon ?? <ChevronDown size={18} color={colors.textMuted} />}
    </Pressable>
  );
}

// ─── Option sheet (replaces <select> / month inputs) ─────────────────────────
export function OptionSheet({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: string[];
  value?: string;
  onSelect: (v: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Cerrar" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.grabber} />
        <Text variant="heading" style={{ color: colors.offWhite, paddingHorizontal: 24, marginBottom: 8 }}>
          {title}
        </Text>
        <ScrollView style={{ maxHeight: 420 }}>
          {options.map((o) => {
            const on = o === value;
            return (
              <Pressable
                key={o}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  onSelect(o);
                  onClose();
                }}
                style={({ pressed }) => [styles.option, pressed && { backgroundColor: "rgba(171,235,104,0.10)" }]}
              >
                <Text style={{ flex: 1, fontSize: 16, color: on ? colors.lime : colors.offWhite, fontFamily: on ? fonts.semibold : fonts.regular }}>{o}</Text>
                {on && <Check size={18} color={colors.lime} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

// ─── Buttons ─────────────────────────────────────────────────────────────────
export function PrimaryButton({ title, disabled, height = 52, style, ...rest }: PressableProps & { title: string; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.primary,
        { height, backgroundColor: disabled ? colors.disabledBg : pressed ? colors.limeHover : colors.lime },
        style,
      ]}
      {...rest}
    >
      <Text style={{ fontFamily: fonts.bold, fontSize: 17, letterSpacing: -0.2, color: disabled ? colors.disabledText : colors.ink }}>{title}</Text>
    </Pressable>
  );
}

export function OutlineButton({ title, icon, height = 48, style, ...rest }: PressableProps & { title: string; icon?: ReactNode; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.outline, { height }, pressed && { backgroundColor: "rgba(245,245,240,0.06)" }, style]}
      {...rest}
    >
      {icon}
      <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.offWhite }}>{title}</Text>
    </Pressable>
  );
}

export function TextButton({ title, color = colors.lime, semibold = false, ...rest }: PressableProps & { title: string; color?: string; semibold?: boolean }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={10} {...rest}>
      {({ pressed }) => <Text style={{ fontSize: 14, color: pressed ? colors.limeHover : color, fontFamily: semibold ? fonts.semibold : fonts.light }}>{title}</Text>}
    </Pressable>
  );
}

export function SocialButtons({ height = 48, google, apple, onPress }: { height?: number; google: string; apple: string; onPress: () => void }) {
  return (
    <View style={{ gap: 10 }}>
      <OutlineButton title={google} icon={<GoogleLogo />} height={height} onPress={onPress} style={styles.social} />
      <OutlineButton title={apple} icon={<AppleLogo />} height={height} onPress={onPress} style={styles.social} />
    </View>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <View style={styles.divider}>
      <View style={styles.dividerLine} />
      <Text variant="small" style={{ color: colors.textMuted, fontFamily: fonts.light }}>{label}</Text>
      <View style={styles.dividerLine} />
    </View>
  );
}

// ─── Checkbox ────────────────────────────────────────────────────────────────
export function Checkbox({ checked, onChange, children, label }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; label: string }) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}
    >
      <View style={[styles.box, checked && { backgroundColor: colors.lime, borderColor: colors.lime }]}>{checked && <Check size={14} color={colors.ink} />}</View>
      <View style={{ flex: 1, paddingTop: 1 }}>{children}</View>
    </Pressable>
  );
}

// ─── Progress (5 segments: signup is 1, registration steps are 2–5) ──────────
export function Progress({ current, total = 5 }: { current: number; total?: number }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Paso ${current} de ${total}`}
      accessibilityValue={{ min: 1, max: total, now: current }}
      style={{ flexDirection: "row", gap: 6 }}
    >
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < current ? colors.lime : colors.disabledBg }} />
      ))}
    </View>
  );
}

// ─── Chips & tags ────────────────────────────────────────────────────────────
export function Chip({ label, selected, disabled, onPress }: { label: string; selected: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !!disabled }}
      style={({ pressed }) => [
        styles.chip,
        selected && { backgroundColor: colors.lime, borderColor: colors.lime },
        !selected && pressed && { borderColor: colors.lime },
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text style={{ fontSize: 14, color: selected ? colors.ink : colors.offWhite, fontFamily: selected ? fonts.semibold : fonts.regular }}>{label}</Text>
    </Pressable>
  );
}

/** Lime removable tag (cities, skills). */
export function Tag({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <View style={styles.tag}>
      <Text style={{ fontSize: 14, fontFamily: fonts.semibold, color: colors.ink }}>{label}</Text>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Quitar ${label}`} style={styles.tagX} hitSlop={4}>
        <Close size={14} color={colors.ink} strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

export function Wrap({ children, gap = 8 }: { children: ReactNode; gap?: number }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>{children}</View>;
}

/** Bold section title with an optional muted aside: "Áreas que te interesan (hasta 3)". */
export function SectionTitle({ title, aside, right }: { title: string; aside?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.offWhite, flexShrink: 1 }}>
        {title}
        {aside ? <Text style={{ fontSize: 16, color: colors.textMuted }}> {aside}</Text> : null}
      </Text>
      {right}
    </View>
  );
}

// ─── Suggestions list (university search, skills) ────────────────────────────
export function Suggestions({ items, onPick, custom, onCustom }: { items: string[]; onPick: (v: string) => void; custom?: string; onCustom?: () => void }) {
  if (!items.length && !custom) return null;
  return (
    <View accessibilityRole="list" style={styles.suggestions}>
      {items.map((s) => (
        <Pressable key={s} onPress={() => onPick(s)} accessibilityRole="button" accessibilityLabel={`Agregar ${s}`} style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}>
          <Text style={{ flex: 1, fontSize: 15, color: colors.offWhite }}>{s}</Text>
          <Plus size={16} color={colors.textMuted} />
        </Pressable>
      ))}
      {custom && onCustom && (
        <Pressable onPress={onCustom} accessibilityRole="button" style={({ pressed }) => [styles.suggestion, items.length > 0 && styles.suggestionSep, pressed && styles.suggestionPressed]}>
          <Text style={{ flex: 1, fontSize: 15, color: colors.lime }}>Agregar “{custom}”</Text>
          <Plus size={16} color={colors.lime} />
        </Pressable>
      )}
    </View>
  );
}

/** Lowercase + strip accents, for forgiving search ("analisis" finds "Análisis de datos"). */
export const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

const styles = StyleSheet.create({
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.backBg, borderWidth: 1, borderColor: colors.backBorder, alignItems: "center", justifyContent: "center" },
  label: { color: colors.textMuted, marginBottom: 8, fontFamily: fonts.light },
  field: { borderWidth: 1.5, borderColor: colors.fieldBorder, borderRadius: 12, backgroundColor: colors.fieldBg, color: colors.offWhite, fontFamily: fonts.regular, fontSize: 16, paddingHorizontal: 16 },
  fieldIcon: { position: "absolute", top: 0, justifyContent: "center" },
  fieldRight: { position: "absolute", right: 2, top: 0, width: 48, alignItems: "center", justifyContent: "center" },
  select: { height: 52, flexDirection: "row", alignItems: "center", gap: 12 },
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: { backgroundColor: colors.forestDeep, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10 },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(245,245,240,0.25)", marginBottom: 14 },
  option: { minHeight: 52, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", gap: 12 },
  primary: { borderRadius: 16, alignItems: "center", justifyContent: "center" },
  outline: { borderWidth: 1.5, borderColor: colors.offWhite, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  social: {},
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.divider },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.fieldBorder, backgroundColor: colors.fieldBg, alignItems: "center", justifyContent: "center" },
  chip: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1.5, borderColor: colors.fieldBorder, justifyContent: "center" },
  tag: { height: 36, paddingLeft: 14, paddingRight: 2, borderRadius: 18, backgroundColor: colors.lime, flexDirection: "row", alignItems: "center", gap: 2 },
  tagX: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  suggestions: { borderWidth: 1.5, borderColor: colors.fieldBorder, borderRadius: 12, backgroundColor: colors.fieldBg, marginTop: 6, paddingVertical: 6 },
  suggestion: { minHeight: 44, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  suggestionSep: { borderTopWidth: 1, borderTopColor: colors.hairline },
  suggestionPressed: { backgroundColor: "rgba(171,235,104,0.10)" },
});
