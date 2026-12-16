import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from "react-native-gesture-handler";
import Animated, { Easing, FadeIn, interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import Svg, { Circle, Path } from "react-native-svg";

import { Close, HeartFill, StarFill } from "@/components/icons";
import { colors, fonts } from "@/constants/theme";
import { money, type Job, type Skill } from "@/lib/jobs";
import { EASE_OUT } from "@/lib/motion";

export type SwipeDir = "left" | "right" | "up"; // discard / save / super like (sent)

const BG = ["#f5f5f0", "#dce4d4", "#c2cfbb", "#aebda6"]; // card colour by depth, front → back
const EXIT_EASE = Easing.bezier(0.45, 0, 0.75, 0.4);
const THRESHOLD = 110;
const THRESHOLD_UP = 130; // finger travel up for a Super like
export const UNDO_MS = 10_000;
const PEEK = 16; // how far each card behind shows above the one in front
const ACTIONS_GAP = 16; // space between the deck box and the action buttons
const UNDO_ROW_H = 52; // 6 + 40 + 6

/* ── One card in the deck ───────────────────────────────────────── */

function DeckCard({
  job,
  depth,
  cardH,
  cardW,
  exiting,
  size,
  onSwipe,
  onOpen,
  onExited,
  canSuperLike,
  onNoSuperLikes,
}: {
  job: Job;
  depth: number;
  cardH: number;
  cardW: number;
  exiting: SwipeDir | null;
  size: CardSize;
  onSwipe: (dir: SwipeDir) => void;
  onOpen: (job: Job) => void;
  onExited: () => void;
  canSuperLike: boolean; // false: none left this week, the card comes back
  onNoSuperLikes: () => void;
}) {
  const front = depth === 0;
  const d = useSharedValue(depth);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const rot = useSharedValue(0);
  const rotX = useSharedValue(0);
  const sc = useSharedValue(1);
  const op = useSharedValue(1);

  // Cards behind move forward smoothly when the front one leaves
  useEffect(() => {
    d.set(withTiming(depth, { duration: 320, easing: EASE_OUT }));
  }, [depth, d]);

  // Fly out (swipe past the threshold, or one of the buttons)
  useEffect(() => {
    if (!exiting) return;
    const t = { duration: 480, easing: EXIT_EASE };
    const target =
      exiting === "left"
        ? { x: 0, y: 220, r: 0, rx: -96, s: 0.92 }
        : exiting === "right"
          ? { x: cardW * 1.2, y: 120, r: 16, rx: -55, s: 0.9 }
          : { x: 0, y: -760, r: -6, rx: 28, s: 0.9 };
    tx.set(withTiming(target.x, t));
    ty.set(withTiming(target.y, t));
    rot.set(withTiming(target.r, t));
    rotX.set(withTiming(target.rx, t));
    sc.set(withTiming(target.s, t));
    op.set(
      withTiming(0, t, (done) => {
        "worklet";
        if (done) scheduleOnRN(onExited);
      }),
    );
  }, [exiting, cardW, onExited, tx, ty, rot, rotX, sc, op]);

  const pan = usePanGesture({
    enabled: front && !exiting,
    minDistance: 6,
    onUpdate: (e) => {
      "worklet";
      tx.set(e.translationX);
      ty.set(e.translationY < 0 ? e.translationY * 0.6 : e.translationY * 0.25);
      rot.set(e.translationX * 0.07);
    },
    onDeactivate: (e) => {
      "worklet";
      // Mostly upwards and far enough: Super like. The card comes back while «¿Por qué te interesa?» opens;
      // it only leaves once that's sent.
      const up = e.translationY < -THRESHOLD_UP && Math.abs(e.translationY) > Math.abs(e.translationX);
      if (!up && e.translationX < -THRESHOLD) scheduleOnRN(onSwipe, "left");
      else if (!up && e.translationX > THRESHOLD) scheduleOnRN(onSwipe, "right");
      else {
        if (up && canSuperLike) scheduleOnRN(onSwipe, "up");
        else if (up) scheduleOnRN(onNoSuperLikes);
        const spring = { damping: 18, stiffness: 220 };
        tx.set(withSpring(0, spring));
        ty.set(withSpring(0, spring));
        rot.set(withSpring(0, spring));
      }
    },
  });
  const tap = useTapGesture({
    enabled: front && !exiting,
    runOnJS: true,
    onActivate: () => onOpen(job),
  });
  const gesture = useCompetingGestures(pan, tap);

  // Dragging up: a lime "Super like" badge and border fade in; full once letting go would send it
  const superLike = useAnimatedStyle(() => {
    const up = Math.max(0, -ty.get()) / (THRESHOLD_UP * 0.6); // ty moves at 0.6× the finger
    const sideways = Math.abs(tx.get()) > -ty.get();
    const v = sideways ? 0 : Math.min(1, up);
    return { opacity: v, transform: [{ scale: 0.85 + 0.15 * v }] };
  });

  const style = useAnimatedStyle(() => {
    const dv = d.get();
    const s = 1 - 0.05 * dv;
    const stackY = -((1 - s) * cardH + PEEK * dv);
    return {
      // The 4th card waits invisible behind the others (the artboard shows two peeking)
      opacity: op.get() * Math.min(1, Math.max(0, 3 - dv)),
      backgroundColor: interpolateColor(dv, [0, 1, 2, 3], BG),
      transform: [
        { perspective: 1400 },
        { translateX: tx.get() },
        { translateY: stackY + ty.get() },
        { rotate: `${rot.get()}deg` },
        { rotateX: `${rotX.get()}deg` },
        { scale: s * sc.get() },
      ],
    };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        entering={FadeIn.duration(220)}
        style={[styles.card, { height: cardH, zIndex: 10 - depth }, style]}
        importantForAccessibility={front ? "auto" : "no-hide-descendants"}
        accessibilityElementsHidden={!front}
        accessible={front}
        accessibilityRole="button"
        accessibilityLabel={front ? `${job.title}, ${job.company}, ${job.match}% de match. Toca para ver el detalle.` : undefined}
      >
        <CardContent job={job} size={size} />
        {front && (
          <Animated.View style={[StyleSheet.absoluteFill, styles.superFrame, superLike]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={styles.superBadge}>
              <StarFill size={16} color={colors.ink} />
              <Text style={styles.superText}>SUPER LIKE</Text>
            </View>
          </Animated.View>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

type CardSize = "full" | "compact" | "tight";
// The deck card has a fixed height: with iOS large text, cap how much its text can grow
const MAX_SCALE = 1.2;

/** full: everything · compact: no description · tight (iPhone SE): one meta line, fewer skills */
function CardContent({ job, size }: { job: Job; size: CardSize }) {
  const r = 12;
  const tight = size === "tight";
  return (
    <View style={{ flex: 1, gap: tight ? 10 : 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.company, { flex: 1 }]} numberOfLines={1}>{job.company}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Svg width={30} height={30} viewBox="0 0 30 30">
            <Circle cx={15} cy={15} r={r} stroke="#dce4d4" strokeWidth={5} fill="none" />
            <Circle cx={15} cy={15} r={r} stroke={colors.forest} strokeWidth={5} strokeLinecap="round" fill="none" strokeDasharray={`${(job.match / 100) * 2 * Math.PI * r} 999`} transform="rotate(-90 15 15)" />
          </Svg>
          <Text maxFontSizeMultiplier={MAX_SCALE} style={styles.matchLabel}>{job.match}% match</Text>
        </View>
      </View>

      <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.title, tight && styles.titleTight]} numberOfLines={tight ? 2 : 3}>{job.title}</Text>
      {size === "full" && <Text maxFontSizeMultiplier={MAX_SCALE} style={styles.desc} numberOfLines={3}>{job.desc}</Text>}

      {tight ? (
        <Text maxFontSizeMultiplier={MAX_SCALE} style={styles.metaTight} numberOfLines={1}>
          {job.mode} · {job.hours} h/sem · {money(job.pay)} MXN
        </Text>
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[job.city, job.mode].map((c) => (
              <View key={c} style={styles.place}><Text maxFontSizeMultiplier={MAX_SCALE} style={styles.placeText}>{c}</Text></View>
            ))}
          </View>

          <View style={styles.stats}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={MAX_SCALE} style={styles.statLabel}>Horario</Text>
              <Text maxFontSizeMultiplier={MAX_SCALE} style={styles.statValue}>{job.hours} h / semana</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={MAX_SCALE} style={styles.statLabel}>Apoyo mensual</Text>
              <Text maxFontSizeMultiplier={MAX_SCALE} style={styles.statValue}>{money(job.pay)} MXN</Text>
            </View>
          </View>
        </>
      )}

      <View style={{ flex: 1, gap: 8 }}>
        {!tight && <Text maxFontSizeMultiplier={MAX_SCALE} style={styles.statLabel}>Habilidades requeridas</Text>}
        <SkillChips skills={job.need} />
      </View>
    </View>
  );
}

const CHIP_H = 28;
const CHIP_GAP = 6;

/** Whether chips of these widths fit in `rows` rows of `width` (flex-wrap, CHIP_GAP between them) */
function fits(widths: number[], width: number, rows: number) {
  let row = 1;
  let x = 0;
  for (const w of widths) {
    const need = x === 0 ? w : x + CHIP_GAP + w;
    if (need <= width) x = need;
    else {
      row += 1;
      x = w;
      if (row > rows) return false;
    }
  }
  return true;
}

/**
 * The vacancy's skills as tags: the ones the student has first, then the missing ones. Only as
 * many as fit in the space left on the card; the rest become one "N más" tag.
 * Every tag is measured once off screen, then the visible ones are picked.
 */
function SkillChips({ skills }: { skills: Skill[] }) {
  const sorted = [...skills].sort((a, b) => b[1] - a[1]);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [moreW, setMoreW] = useState(0);
  const measured = moreW > 0 && sorted.every(([n]) => widths[n] !== undefined);

  let shown = sorted.length;
  if (box && measured) {
    const rows = Math.max(1, Math.floor((box.h + CHIP_GAP) / (CHIP_H + CHIP_GAP)));
    const ws = sorted.map(([n]) => Math.min(widths[n], box.w));
    if (!fits(ws, box.w, rows)) {
      shown = 0;
      for (let k = sorted.length - 1; k >= 0; k--) {
        if (fits([...ws.slice(0, k), moreW], box.w, rows)) {
          shown = k;
          break;
        }
      }
    }
  }
  const more = sorted.length - shown;

  return (
    <View style={{ flex: 1, minHeight: CHIP_H, overflow: "hidden" }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {/* Off-screen copies, only to measure each tag's width */}
      {!measured && (
        <View style={styles.measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {sorted.map(([name, has]) => (
            <View key={name} onLayout={(e) => { const w = e.nativeEvent.layout.width; setWidths((m) => ({ ...m, [name]: w })); }}>
              <SkillChip name={name} has={!!has} />
            </View>
          ))}
          <View onLayout={(e) => { const w = e.nativeEvent.layout.width; setMoreW(w); }}>
            <MoreChip n={99} />
          </View>
        </View>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: CHIP_GAP, opacity: measured && box ? 1 : 0 }}>
        {sorted.slice(0, shown).map(([name, has]) => <SkillChip key={name} name={name} has={!!has} />)}
        {more > 0 && <MoreChip n={more} />}
      </View>
    </View>
  );
}

function SkillChip({ name, has }: { name: string; has: boolean }) {
  return (
    <View style={[styles.skill, { backgroundColor: has ? colors.lime : "#ffd9d2" }]} accessible accessibilityLabel={`${name} (${has ? "la tienes" : "te falta"})`}>
      <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={has ? colors.ink : "#a3261a"} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <Path d={has ? "M5 12l5 5 9-10" : "M6 6l12 12M18 6L6 18"} />
      </Svg>
      <Text maxFontSizeMultiplier={MAX_SCALE} numberOfLines={1} style={[styles.skillText, { flexShrink: 1, color: has ? colors.ink : "#a3261a" }]}>{name}</Text>
    </View>
  );
}

function MoreChip({ n }: { n: number }) {
  return (
    <View style={[styles.skill, { backgroundColor: "rgba(13,13,13,0.08)" }]} accessible accessibilityLabel={`y ${n} más`}>
      <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.skillText, { color: colors.ink }]}>{n} más</Text>
    </View>
  );
}

/* ── Deck + actions + Deshacer ──────────────────────────────────── */

export type DeckProps = {
  jobs: Job[];
  index: number;
  exiting: SwipeDir | null;
  onSwipe: (dir: SwipeDir) => void;
  canSuperLike: boolean;
  onNoSuperLikes: () => void;
  onSuperLike: () => void; // ★ opens "Me interesa"; the card leaves only once it's sent
  onExited: () => void;
  onOpen: (job: Job) => void;
  onRestart: () => void;
  // Deshacer
  acted: boolean; // any action this session → the row is shown from then on
  undoUntil: number;
  canUndo: boolean; // false right after a super like (already sent)
  onUndo: () => void;
};

export function Deck(p: DeckProps) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  // The visible stack runs from the top of the back card (two cards peek, 16pt each) to the
  // bottom of the front card. Centre it between the title and the action buttons: the box ends
  // ACTIONS_GAP above the buttons, so that gap counts as part of the space below.
  const cardH = Math.max(240, Math.min(420, box.h - 64));
  const stackH = cardH + PEEK * 2;
  const stackTop = Math.max(0, (box.h + ACTIONS_GAP - stackH) / 2);
  const top = Math.min(stackTop + PEEK * 2, box.h - cardH);
  const done = p.index >= p.jobs.length;
  const visible = p.jobs.slice(p.index, p.index + 4);

  return (
    <View style={{ flex: 1 }}>
      <View
        style={{ flex: 1, marginHorizontal: 20 }}
        onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        accessibilityLabel="Vacantes"
        accessibilityLiveRegion="polite"
      >
        {box.h > 0 && (
          <View style={{ position: "absolute", left: 0, right: 0, top, height: cardH }}>
            {done ? (
              <DeckEmpty onRestart={p.onRestart} />
            ) : (
              visible
                .map((job, d) => (
                  <DeckCard
                    key={job.id}
                    job={job}
                    depth={d}
                    cardH={cardH}
                    cardW={box.w}
                    size={cardH >= 380 ? "full" : cardH >= 300 ? "compact" : "tight"}
                    exiting={d === 0 ? p.exiting : null}
                    onSwipe={p.onSwipe}
                    canSuperLike={p.canSuperLike}
                    onNoSuperLikes={p.onNoSuperLikes}
                    onOpen={p.onOpen}
                    onExited={p.onExited}
                  />
                ))
                .reverse() // back cards first so the front one is drawn on top
            )}
          </View>
        )}
      </View>

      <View style={styles.actions}>
        <ActionButton label="Descartar" disabled={done || !!p.exiting} onPress={() => p.onSwipe("left")} style={styles.discard} pressedBg="rgba(245,245,240,0.06)">
          <Close size={26} color={colors.offWhite} strokeWidth={2.4} />
        </ActionButton>
        <ActionButton label="Super like" disabled={done || !!p.exiting} onPress={p.onSuperLike} style={styles.superLike} pressedBg="rgba(171,235,104,0.12)">
          <StarFill size={20} color={colors.lime} />
        </ActionButton>
        <ActionButton label="Guardar" disabled={done || !!p.exiting} onPress={() => p.onSwipe("right")} style={styles.save} pressedBg={colors.limeHover}>
          <HeartFill size={28} color={colors.ink} />
        </ActionButton>
      </View>

      <Undo acted={p.acted} undoUntil={p.undoUntil} canUndo={p.canUndo} onUndo={p.onUndo} />
    </View>
  );
}

function ActionButton({ label, disabled, onPress, style, pressedBg, children }: { label: string; disabled: boolean; onPress: () => void; style: object; pressedBg: string; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.action, style, pressed && { backgroundColor: pressedBg }, disabled && { opacity: 0.35 }]}
    >
      {children}
    </Pressable>
  );
}

function DeckEmpty({ onRestart, title = "Viste todas las vacantes", body = "Ajusta tus filtros para ver más." }: { onRestart?: () => void; title?: string; body?: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySub}>{body}</Text>
      {onRestart && (
        <Pressable onPress={onRestart} accessibilityRole="button" style={({ pressed }) => [styles.restart, pressed && { backgroundColor: "rgba(171,235,104,0.12)" }]}>
          <Text style={styles.restartText}>Volver a empezar</Text>
        </Pressable>
      )}
    </View>
  );
}
export { DeckEmpty };

/** Deshacer: hidden until the first action, live for 10 s after each one, dimmed afterwards. */
function Undo({ acted, undoUntil, canUndo, onUndo }: { acted: boolean; undoUntil: number; canUndo: boolean; onUndo: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!undoUntil) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= undoUntil) clearInterval(id);
    }, 100);
    return () => clearInterval(id);
  }, [undoUntil]);

  const left = Math.max(0, undoUntil - now);
  const active = canUndo && left > 0;
  const secs = Math.ceil(left / 1000);
  const C = 2 * Math.PI * 10;

  // Nothing to undo yet: render no button at all, only its empty slot, so the deck doesn't
  // resize when it shows up after the first swipe / Guardar / Super like.
  if (!acted) return <View style={{ height: UNDO_ROW_H }} />;

  return (
    <Animated.View entering={FadeIn.duration(250)} style={{ height: UNDO_ROW_H, justifyContent: "center", alignItems: "center" }}>
      <Pressable
        onPress={onUndo}
        disabled={!active}
        accessibilityRole="button"
        accessibilityLabel={active ? `Deshacer, quedan ${secs} segundos` : "Deshacer"}
        accessibilityState={{ disabled: !active }}
        style={[styles.undo, { backgroundColor: active ? "rgba(171,235,104,0.12)" : "transparent", opacity: active ? 1 : 0.35 }]}
      >
        {({ pressed }) => (
          <>
            <View style={{ width: 26, height: 26, alignItems: "center", justifyContent: "center" }}>
              <Svg width={26} height={26} viewBox="0 0 26 26" style={StyleSheet.absoluteFill}>
                <Circle cx={13} cy={13} r={10} fill="none" stroke="rgba(245,245,240,0.2)" strokeWidth={3} />
                {active && (
                  <Circle cx={13} cy={13} r={10} fill="none" stroke={colors.lime} strokeWidth={3} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - left / UNDO_MS)} transform="rotate(-90 13 13)" />
                )}
              </Svg>
              {active && <Text style={styles.undoSecs}>{secs}</Text>}
            </View>
            <Text style={[styles.undoText, pressed && active && { color: colors.lime }]}>Deshacer</Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    overflow: "hidden",
    padding: 20,
    borderRadius: 16,
    transformOrigin: "50% 100%",
  },
  company: { fontFamily: fonts.light, fontSize: 14, color: "#3d4a3e", paddingTop: 2 },
  matchLabel: { fontFamily: fonts.black, fontSize: 15, letterSpacing: -0.3, color: colors.ink },
  titleTight: { fontSize: 22, lineHeight: 24, letterSpacing: -0.77 },
  metaTight: { fontFamily: fonts.semibold, fontSize: 14, color: "#2c3a2d" },
  title: { marginTop: -4, fontFamily: fonts.black, fontSize: 26, lineHeight: 27, letterSpacing: -0.91, color: colors.ink },
  desc: { marginTop: -6, fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: "#2c3a2d" },
  place: { height: 30, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.ink, borderRadius: 15, justifyContent: "center" },
  placeText: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  stats: { flexDirection: "row", gap: 12, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: "rgba(13,13,13,0.12)" },
  statLabel: { fontFamily: fonts.light, fontSize: 12, lineHeight: 16, color: "#3d4a3e" },
  statValue: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.ink },
  skill: { height: CHIP_H, maxWidth: "100%", paddingHorizontal: 10, borderRadius: 8, flexDirection: "row", alignItems: "center", gap: 5 },
  superFrame: { borderRadius: 16, borderWidth: 3, borderColor: colors.lime, backgroundColor: "rgba(171,235,104,0.14)", alignItems: "center", justifyContent: "flex-end", paddingBottom: 28 },
  superBadge: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, height: 40, borderRadius: 20, backgroundColor: colors.lime, transform: [{ rotate: "-4deg" }] },
  superText: { fontFamily: fonts.black, fontSize: 16, letterSpacing: 1.2, color: colors.ink },
  measure: { position: "absolute", left: 0, right: 0, top: 0, opacity: 0, flexDirection: "row", flexWrap: "wrap", gap: CHIP_GAP },
  skillText: { fontFamily: fonts.semibold, fontSize: 13 },

  actions: { paddingTop: ACTIONS_GAP, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 22 },
  action: { alignItems: "center", justifyContent: "center" },
  discard: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: colors.offWhite },
  superLike: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: colors.lime },
  save: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.lime },

  undo: { height: 40, paddingLeft: 8, paddingRight: 14, borderRadius: 20, flexDirection: "row", alignItems: "center", gap: 8 },
  undoSecs: { fontFamily: fonts.bold, fontSize: 10, color: colors.offWhite },
  undoText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.offWhite },

  empty: { flex: 1, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.emptyIcon, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  emptyTitle: { fontFamily: fonts.black, fontSize: 22, letterSpacing: -0.44, color: colors.offWhite, textAlign: "center" },
  emptySub: { fontFamily: fonts.light, fontSize: 14, color: colors.bodyOnForest, textAlign: "center" },
  restart: { height: 44, paddingHorizontal: 18, borderWidth: 1.5, borderColor: colors.lime, borderRadius: 12, justifyContent: "center" },
  restartText: { fontFamily: fonts.bold, fontSize: 15, color: colors.lime },
});
