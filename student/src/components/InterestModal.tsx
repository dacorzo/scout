import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { StarFill } from "@/components/icons";
import { SuccessScreen } from "@/components/SuccessScreen";
import { colors, fonts } from "@/constants/theme";
import { EASE_OUT } from "@/lib/motion";
import { SUPER_LIKES_PER_WEEK, store, superLikesLeft } from "@/lib/student-store";
import { exito } from "@/lib/haptics";

const MIN = 100;
const MAX = 500;
const CLOSE_EASE = Easing.bezier(0.5, 0, 0.75, 0.3);
// A change that adds more than this many characters at once is a paste (or a drop): ignored.
// Keyboard suggestions and swipe typing add one word at a time, well under this.
const PASTE_JUMP = 24;

export type InterestJob = { id: string; company: string; title: string };

/**
 * "Me interesa": why-I'm-interested form (≥ 100 typed characters, no pasting) with an optional
 * Super like, then a full-screen "Listo". `embedded` renders it as an overlay inside another
 * modal (the vacancy detail); otherwise it opens its own.
 */
export function InterestModal({
  job,
  superLike = false,
  embedded = false,
  onClose,
  onSuccess,
  onContinue,
  onViewApps,
}: {
  job: InterestJob;
  superLike?: boolean;
  embedded?: boolean;
  onClose: () => void;
  onSuccess?: (info: { priority: boolean; left: number }) => void;
  onContinue: () => void;
  onViewApps: () => void;
}) {
  const content = <InterestContent {...{ job, superLike, onClose, onSuccess, onContinue, onViewApps }} />;
  if (embedded) return <View style={StyleSheet.absoluteFill}>{content}</View>;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {content}
    </Modal>
  );
}

function InterestContent({
  job,
  superLike,
  onClose,
  onSuccess,
  onContinue,
  onViewApps,
}: {
  job: InterestJob;
  superLike: boolean;
  onClose: () => void;
  onSuccess?: (info: { priority: boolean; left: number }) => void;
  onContinue: () => void;
  onViewApps: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft] = useState(() => store.draft(job.id));
  const [phase, setPhase] = useState<"form" | "success">("form");
  const [text, setText] = useState(draft?.text ?? "");
  const [priority, setPriority] = useState(draft ? draft.priority : superLike);
  const [restored] = useState(!!draft?.text);
  const [error, setError] = useState("");
  const [focused, setFocused] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [left, setLeft] = useState(() => superLikesLeft());
  const [sentPriority, setSentPriority] = useState(false);

  const ready = text.length >= MIN;

  // Sheet + scrim
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(1, { duration: 500, easing: EASE_OUT }));
  }, [p]);
  const scrim = useAnimatedStyle(() => ({ opacity: p.get() }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.get()) * 520 }] }));

  // Cancel keeps the draft (restored for 30 min) — only sending clears it.
  const cancel = () => {
    p.set(
      withTiming(0, { duration: 320, easing: CLOSE_EASE }, (done) => {
        "worklet";
        if (done) scheduleOnRN(onClose);
      }),
    );
  };

  const saveDraft = (t: string, prio: boolean) => store.setDraft(job.id, t || prio !== superLike ? { text: t, priority: prio, at: Date.now() } : null);

  const onType = (next: string) => {
    if (next.length - text.length > PASTE_JUMP) return; // no pasting
    setText(next);
    if (error && next.length >= MIN) setError("");
    saveDraft(next, priority);
  };

  const togglePriority = () => {
    if (!priority && left <= 0) return;
    if (!priority) setBurstKey((k) => k + 1);
    setPriority(!priority);
    saveDraft(text, !priority);
  };

  const send = () => {
    if (!ready) return setError(`Escribe al menos ${MIN} caracteres para continuar`);
    const nowLeft = store.apply(job.id, text, priority);
    exito();
    setSentPriority(priority);
    setLeft(nowLeft);
    setPhase("success");
    onSuccess?.({ priority, left: nowLeft });
  };

  if (phase === "success") {
    return (
      <SuccessScreen
        style={StyleSheet.absoluteFill}
        title="Listo"
        message={`Le avisamos a ${job.company} que te interesa. Suelen responder en 2\u00a0días.`}
        note={sentPriority ? `Marcaste esta como Super like. Te quedan ${left} esta semana.` : undefined}
        primary={{ label: "Seguir descubriendo", onPress: onContinue }}
        secondary={{ label: "Ver mis postulaciones", onPress: onViewApps }}
      />
    );
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(16,55,19,0.5)" }, scrim]}>
        <Pressable style={{ flex: 1 }} onPress={cancel} accessibilityRole="button" accessibilityLabel="Cancelar" />
      </Animated.View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end" }} pointerEvents="box-none">
        <Animated.View
          style={[styles.sheet, { paddingBottom: Math.max(30, insets.bottom + 8) }, sheet]}
          accessibilityViewIsModal
          role="dialog"
          aria-modal
          aria-labelledby="mi-q"
        >
          <View style={styles.handle}><View style={styles.handlePill} /></View>

          <View style={{ paddingTop: 4, gap: 4 }}>
            <Text style={styles.company}>{job.company}</Text>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <Text style={[styles.title, { flexShrink: 1 }]}>{job.title}</Text>
              {priority && <View style={{ marginTop: 3 }}><StarFill size={20} color={colors.lime} /></View>}
            </View>
          </View>

          <Pressable
            onPress={togglePriority}
            style={styles.superRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: priority, disabled: !priority && left <= 0 }}
            accessibilityLabel={`Dar Super like. Tienes ${left} de ${SUPER_LIKES_PER_WEEK} Super likes esta semana`}
          >
            <View>
              <View style={[styles.check, priority && styles.checkOn]}>
                {priority && (
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M5 12l5 5 9-10" />
                  </Svg>
                )}
              </View>
              {burstKey > 0 && <StarBurst key={burstKey} />}
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.superLabel}>Dar Super like ★</Text>
              <Text style={styles.superNote}>Tienes {left} de {SUPER_LIKES_PER_WEEK} Super likes esta semana</Text>
            </View>
          </Pressable>

          <Text nativeID="mi-q" style={styles.question}>¿Por qué te interesa esta vacante?</Text>
          <View style={{ marginTop: 10 }}>
            <TextInput
              value={text}
              onChangeText={onType}
              multiline
              maxLength={MAX}
              placeholder="Escríbelo tú — no se puede pegar texto"
              placeholderTextColor={colors.placeholder}
              contextMenuHidden // no paste menu
              textAlignVertical="top"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              accessibilityLabel="¿Por qué te interesa esta vacante?"
              aria-invalid={!!error}
              aria-describedby="mi-count mi-err"
              style={[styles.input, Platform.OS === "web" && ({ outlineStyle: "none" } as object), { borderColor: error ? "#ff9b85" : focused ? colors.lime : colors.fieldBorder }]}
            />
            <Text nativeID="mi-count" style={[styles.count, ready && { fontFamily: fonts.bold, color: colors.lime }]}>
              {text.length} / {MAX}
            </Text>
          </View>
          {error ? (
            <Text nativeID="mi-err" role="alert" style={styles.error}>{error}</Text>
          ) : restored ? (
            <Text style={styles.restored}>Recuperamos lo que habías escrito.</Text>
          ) : null}

          <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable onPress={cancel} accessibilityRole="button" style={{ height: 52, paddingHorizontal: 16, justifyContent: "center" }}>
              {({ pressed }) => <Text style={[styles.cancel, pressed && { color: colors.lime }]}>Cancelar</Text>}
            </Pressable>
            <Pressable
              onPress={send}
              accessibilityRole="button"
              aria-disabled={!ready}
              accessibilityHint={ready ? undefined : `Escribe al menos ${MIN} caracteres`}
              style={({ pressed }) => [styles.primary, { flex: 1, backgroundColor: ready ? (pressed ? colors.limeHover : colors.lime) : colors.disabledBg }]}
            >
              <Text style={[styles.primaryText, !ready && { color: colors.disabledText }]}>Enviar</Text>
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ── Star burst when Super like gets checked ───────────────────── */

const STARS = Array.from({ length: 14 }, (_, k) => {
  const a = ((k * (360 / 14) + ((k * 47) % 17) - 8) * Math.PI) / 180;
  const dist = 30 + ((k * 37) % 5) * 6;
  const size = 8 + ((k * 53) % 4) * 3;
  return {
    dx: Math.round(Math.cos(a) * dist * 1.2),
    dy: Math.round(Math.sin(a) * dist * 0.85 - 6),
    r: (k % 2 ? 1 : -1) * (120 + k * 15),
    size,
    delay: (k * 17) % 50,
    color: k % 3 === 0 ? colors.offWhite : colors.lime,
  };
});

function StarBurst() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 12, top: 12 }}>
      {STARS.map((s, i) => <Particle key={i} {...s} />)}
    </View>
  );
}

const X_EASE = Easing.bezier(0.15, 0.75, 0.35, 1);
const UP_EASE = Easing.bezier(0.2, 0.8, 0.4, 1);
const FALL_EASE = Easing.bezier(0.45, 0, 0.85, 0.55);

function Particle({ dx, dy, r, size, delay, color }: (typeof STARS)[number]) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const s = useSharedValue(0.3);
  const rot = useSharedValue(0);
  const o = useSharedValue(1);

  useEffect(() => {
    // 700ms: rise to dy in the first 28%, then fall 46pt; fade out after 45%
    const up = { duration: 196, easing: UP_EASE };
    const fall = { duration: 504, easing: FALL_EASE };
    x.set(withDelay(delay, withTiming(dx, { duration: 700, easing: X_EASE })));
    y.set(withDelay(delay, withSequence(withTiming(dy, up), withTiming(dy + 46, fall))));
    s.set(withDelay(delay, withSequence(withTiming(1, up), withTiming(0.75, fall))));
    rot.set(withDelay(delay, withSequence(withTiming(r * 0.35, up), withTiming(r, fall))));
    o.set(withDelay(delay, withSequence(withTiming(1, { duration: 315 }), withTiming(0, { duration: 385 }))));
  }, [dx, dy, r, delay, x, y, s, rot, o]);

  const style = useAnimatedStyle(() => ({
    opacity: o.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: s.get() }, { rotate: `${rot.get()}deg` }],
  }));

  return (
    <Animated.View style={[{ position: "absolute", left: -size / 2, top: -size / 2 }, style]}>
      <StarFill size={size} color={color} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.forest,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: "rgba(245,245,240,0.10)",
    paddingHorizontal: 20,
  },
  handle: { height: 28, alignItems: "center", justifyContent: "center" },
  handlePill: { width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(245,245,240,0.35)" },
  company: { fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
  title: { fontFamily: fonts.black, fontSize: 24, lineHeight: 26, letterSpacing: -0.72, color: colors.offWhite },

  superRow: {
    marginTop: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "rgba(245,245,240,0.10)",
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.fieldBorder, backgroundColor: colors.fieldBg, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.lime, borderColor: colors.lime },
  superLabel: { fontFamily: fonts.regular, fontSize: 16, color: colors.offWhite },
  superNote: { fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },

  question: { marginTop: 20, fontFamily: fonts.light, fontSize: 12, letterSpacing: 1.9, textTransform: "uppercase", color: colors.textMuted },
  input: {
    minHeight: 132,
    maxHeight: 200,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 30,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: colors.fieldBg,
    color: colors.offWhite,
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 23,
  },
  count: { position: "absolute", right: 14, bottom: 10, fontFamily: fonts.light, fontSize: 12, color: colors.placeholder },
  error: { marginTop: 8, fontFamily: fonts.regular, fontSize: 13, color: "#ff9b85" },
  restored: { marginTop: 8, fontFamily: fonts.light, fontSize: 13, color: colors.lime },
  cancel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.offWhite },
  primary: { height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },

});
