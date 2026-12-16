import { Image } from "expo-image";
import { useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useFrameDimensions } from "@/components/WebFrame";
import { GestureDetector, GestureHandlerRootView, useCompetingGestures, useNativeGesture, usePanGesture, useTapGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { CompanySheet } from "@/components/CompanySheet";
import { InterestModal } from "@/components/InterestModal";
import { colors, fonts } from "@/constants/theme";
import { jobMeta, type Job } from "@/lib/jobs";
import { EASE_OUT, pop } from "@/lib/motion";

const CLOSE_EASE = Easing.bezier(0.5, 0, 0.75, 0.3);
const SETTLE_EASE = Easing.bezier(0.2, 0.85, 0.25, 1);
const DISMISS = 120;

export type JobDetailProps = {
  job: Job | null; // null = closed (the last job stays on screen while it slides away)
  saved?: boolean;
  priority?: boolean;
  stage?: number; // 0 = not applied; 1–4 = Te interesa / Aplicaste / Entrevista / Oferta
  autoInterest?: boolean; // open "Me interesa" 650ms after opening
  superLike?: boolean; // …with Super like pre-checked
  onClose: () => void;
  onSave: () => void;
  onRemove: () => void;
  onTogglePriority: () => void;
  onApplied?: (info: { priority: boolean; left: number }) => void;
  onDecline?: (job: Job) => void;
  onContinue: () => void;
  onViewApps: () => void;
  onOpenJob?: (job: Job) => void; // a vacancy tapped on the company profile
  onCompleteApplication?: (job: Job) => void; // invited: "Confirmar aplicación" opens the company's form
  onViewOffer?: (job: Job) => void; // stage 4: "Ver oferta" opens the offer
  onViewInterview?: (job: Job) => void; // stage 3: "Ver entrevista" opens the interview
};

/** Ficha de vacante: full sheet over the app, swipe the handle down (or tap it) to close. */
export function JobDetailSheet(props: JobDetailProps) {
  const [shown, setShown] = useState<Job | null>(props.job);
  if (props.job && props.job !== shown) setShown(props.job);
  const [mounted, setMounted] = useState(!!props.job);
  if (props.job && !mounted) setMounted(true);

  const p = useSharedValue(0);
  const open = !!props.job;
  useEffect(() => {
    if (!mounted) return;
    if (open) p.set(withTiming(1, { duration: 500, easing: EASE_OUT }));
    else
      p.set(
        withTiming(0, { duration: 340, easing: CLOSE_EASE }, (done) => {
          "worklet";
          if (done) scheduleOnRN(setMounted, false);
        }),
      );
  }, [open, mounted, p]);

  if (!mounted || !shown) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={props.onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Sheet key={shown.id} {...props} job={shown} p={p} />
      </GestureHandlerRootView>
    </Modal>
  );
}

function Sheet({ job, p, saved = false, priority = false, stage = 0, autoInterest, superLike, onClose, onSave, onRemove, onTogglePriority, onApplied, onDecline, onContinue, onViewApps, onOpenJob, onCompleteApplication, onViewOffer, onViewInterview }: JobDetailProps & { job: Job; p: ReturnType<typeof useSharedValue<number>> }) {
  const insets = useSafeAreaInsets();
  const { height } = useFrameDimensions();
  const [interest, setInterest] = useState(false);
  const [asking, setAsking] = useState(false); // "¿Rechazar la invitación?"
  const [companyOpen, setCompanyOpen] = useState(false);
  // Invited: "Te interesa" (stage 1) still has to confirm the application; it counts once sent (stage 2)
  const applied = job?.invited ? stage >= 2 : stage > 0;

  useEffect(() => {
    if (!autoInterest) return;
    const t = setTimeout(() => setInterest(true), 650);
    return () => clearTimeout(t);
  }, [autoInterest]);

  // Drag the handle down to dismiss
  const dragY = useSharedValue(0);
  const pan = usePanGesture({
    minDistance: 4,
    onUpdate: (e) => {
      "worklet";
      dragY.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      "worklet";
      if (e.translationY > DISMISS) scheduleOnRN(onClose);
      else dragY.set(withTiming(0, { duration: 260, easing: SETTLE_EASE }));
    },
  });
  const tap = useTapGesture({ runOnJS: true, onActivate: () => onClose() });
  const handleGesture = useCompetingGestures(pan, tap);

  // Dragging down anywhere on the card closes it too, once the content is scrolled all the way up:
  // the card's scroll and this drag run together; the drag only moves the card while the scroll is at the top.
  const scrollY = useSharedValue(0);
  const base = useSharedValue(-1); // finger travel when the content reached the top (-1 = not at the top yet)
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.set(e.contentOffset.y);
    },
  });
  const scrollGesture = useNativeGesture({});
  const bodyPan = usePanGesture({
    simultaneousWith: scrollGesture,
    activeOffsetY: [-12, 12],
    onBegin: () => {
      "worklet";
      base.set(-1);
    },
    onUpdate: (e) => {
      "worklet";
      if (scrollY.get() <= 0 && e.translationY > 0) {
        if (base.get() < 0) base.set(e.translationY);
        dragY.set(Math.max(0, e.translationY - base.get()));
      } else if (dragY.get() > 0) {
        dragY.set(Math.max(0, e.translationY - Math.max(0, base.get())));
      }
    },
    onDeactivate: (e) => {
      "worklet";
      if (dragY.get() > DISMISS || (dragY.get() > 40 && e.velocityY > 900)) scheduleOnRN(onClose);
      else dragY.set(withTiming(0, { duration: 260, easing: SETTLE_EASE }));
      base.set(-1);
    },
  });

  const top = Math.max(44, insets.top);
  const backdrop = useAnimatedStyle(() => ({ opacity: p.get() }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.get()) * height + dragY.get() }] }));

  const scrollPad = (job.invited ? 190 : 140) + insets.bottom;

  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(4,14,5,0.75)" }, backdrop]} />
      <Animated.View style={[styles.sheet, { top }, sheet]} accessibilityViewIsModal role="article">
        <GestureDetector gesture={handleGesture}>
          <View style={styles.handle} accessible accessibilityRole="button" accessibilityLabel="Cerrar vacante">
            <View style={styles.handlePill} />
          </View>
        </GestureDetector>

        <GestureDetector gesture={bodyPan}>
        <View style={{ flex: 1 }}>
        <GestureDetector gesture={scrollGesture}>
        <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} bounces={false} overScrollMode="never" style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: scrollPad }} showsVerticalScrollIndicator={false}>
          <Header job={job} saved={saved} priority={priority} onTogglePriority={onTogglePriority} onOpenCompany={() => setCompanyOpen(true)} />

          {job.invited && (
            <View style={styles.invite}>
              <Text style={styles.inviteTitle}>{job.company} te invitó a aplicar</Text>
              <Text style={styles.inviteNote}>Tienes hasta el {job.invited.deadline} para responder</Text>
            </View>
          )}

          <View style={[styles.tiles, { marginTop: job.invited ? 14 : 28 }]}>
            {(() => {
              const pay = job.payShort ?? `$${Math.round(job.pay / 1000)}k`;
              return [
                [pay, "Pago mensual (MXN)", pay.length <= 5 ? 28 : pay.length <= 7 ? 24 : 20],
                [`${job.hours} h`, "Por semana", 28],
                [job.duration, "Duración", 28],
                [job.start, "Inicio", 28],
              ] as const;
            })().map(([value, label, size]) => (
              <View key={label} style={styles.tile}>
                <Text style={[styles.tileValue, { fontSize: size, letterSpacing: -0.035 * size }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
                <Text style={styles.tileLabel}>{label}</Text>
              </View>
            ))}
          </View>

          <Stage job={job} stage={stage} />

          <Section title="Descripción">
            <Text style={styles.body}>{[job.desc, job.more].filter(Boolean).join(" ")}</Text>
          </Section>
          <Section title="Responsabilidades"><Numbered items={job.resp} /></Section>
          <Section title="Buscamos a alguien" accent>
            <Text style={[styles.body, { fontSize: 15, lineHeight: 22 }]}>
              {job.ideal || "Buscamos a alguien con ganas de aprender, organizado y con iniciativa para proponer mejoras."}
            </Text>
          </Section>
          <Section title="Beneficios">
            <Numbered items={job.benefits || ["Apoyo económico mensual", "Horario flexible en semana de exámenes", "Mentoría con el equipo"]} />
          </Section>
          <Section title="Para quién"><Text style={styles.body}>{job.forWho}</Text></Section>
          <Section title="Sobre la empresa">
            <Text style={styles.body}>{job.about}</Text>
            <View style={{ marginTop: 18, gap: 6 }}>
              {job.values.map((v, i) => (
                <Text key={v} style={[styles.value, i === job.values.length - 1 && { color: colors.lime }]}>{v}</Text>
              ))}
            </View>
          </Section>
          <View style={styles.life}>
            <Text style={styles.lifeTitle} accessibilityRole="header">Así es la vida aquí</Text>
            <Text style={styles.lifeBody}>{job.life || job.about}</Text>
          </View>
        </Animated.ScrollView>
        </GestureDetector>
        </View>
        </GestureDetector>

        <View style={[styles.bar, job.invited ? styles.barInvited : null, { paddingBottom: Math.max(job.invited ? 26 : 30, insets.bottom + 8) }]}>
          {job.invited && !applied ? (
            <>
              <PrimaryCta label="Confirmar aplicación" onPress={() => (onCompleteApplication ? onCompleteApplication(job) : setInterest(true))} />
              <Pressable onPress={() => setAsking(true)} accessibilityRole="button" style={({ pressed }) => [styles.ghost, { height: 48 }, pressed && styles.ghostPressed]}>
                <Text style={[styles.ghostText, { fontFamily: fonts.semibold }]}>Rechazar invitación</Text>
              </Pressable>
            </>
          ) : (
            <>
              {!applied && (
                <Pressable
                  onPress={saved ? onRemove : onSave}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.ghost, { paddingHorizontal: 16 }, saved && { borderColor: "#ff9b85" }, pressed && styles.ghostPressed]}
                >
                  <Text style={[styles.ghostText, saved && { color: "#ff9b85" }]}>{saved ? "Eliminar" : "Guardar"}</Text>
                </Pressable>
              )}
              {stage === 4 && onViewOffer ? (
                <PrimaryCta label="Ver oferta" onPress={() => onViewOffer(job)} flex />
              ) : stage === 3 && onViewInterview ? (
                <PrimaryCta label="Ver entrevista" onPress={() => onViewInterview(job)} flex />
              ) : applied ? (
                <View style={styles.sent} accessibilityRole="text">
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.lime} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><Path d="M5 12l5 5 9-10" /></Svg>
                  <Text style={[styles.primaryText, { color: colors.lime }]}>Solicitud enviada</Text>
                </View>
              ) : (
                <PrimaryCta label="Me interesa" onPress={() => setInterest(true)} flex />
              )}
            </>
          )}
        </View>

        {/* Company profile: a card of the same shape sliding over this one */}
        {companyOpen && (
          <CompanySheet
            company={job.company}
            companyId={job.companyId}
            avatar={job.avatar}
            onClose={() => setCompanyOpen(false)}
            onJobSelect={(j) => (j.id === job.id || !onOpenJob ? setCompanyOpen(false) : onOpenJob(j))}
          />
        )}
      </Animated.View>

      {asking && (
        <DeclineDialog
          job={job}
          onKeep={() => setAsking(false)}
          onDecline={() => {
            setAsking(false);
            onDecline?.(job);
          }}
        />
      )}

      {interest && (
        <InterestModal
          embedded
          job={job}
          superLike={superLike}
          onClose={() => setInterest(false)}
          onSuccess={onApplied}
          onContinue={onContinue}
          onViewApps={onViewApps}
        />
      )}
    </>
  );
}

/* ── Pieces ─────────────────────────────────────────────────────── */

function Header({ job, saved, priority, onTogglePriority, onOpenCompany }: { job: Job; saved: boolean; priority: boolean; onTogglePriority: () => void; onOpenCompany: () => void }) {
  const r = 12;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable onPress={onOpenCompany} accessibilityElementsHidden importantForAccessibility="no" style={styles.avatar}>
          {job.logo ? <Image source={{ uri: job.logo }} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Text style={styles.avatarText}>{job.company[0]}</Text>}
        </Pressable>
        <Pressable onPress={onOpenCompany} accessibilityRole="link" accessibilityLabel={`Ver perfil de ${job.company}`} style={{ flex: 1 }}>
          <Text style={styles.companyLink} numberOfLines={1}>{job.company}</Text>
        </Pressable>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Svg width={32} height={32} viewBox="0 0 30 30">
            <Circle cx={15} cy={15} r={r} fill="none" stroke={colors.track} strokeWidth={5} />
            <Circle cx={15} cy={15} r={r} fill="none" stroke={colors.lime} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${(job.match / 100) * 2 * Math.PI * r} 999`} transform="rotate(-90 15 15)" />
          </Svg>
          <Text style={styles.match}>{job.match}% match</Text>
        </View>
      </View>

      {/* Wide compressed headline: set 128% wide, then squeezed to 78% */}
      <View style={{ marginTop: 22 }}>
        <Text style={styles.title} accessibilityRole="header">{job.title}</Text>
      </View>

      <View style={{ marginTop: 20, flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.lime} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><Path d="M5 12l5 5 9-10" /></Svg>
        <Text style={styles.verified}>Empresa verificada</Text>
      </View>
      {job.response != null && <Text style={styles.response}>Responde el {job.response}% de las solicitudes</Text>}
      <Text style={styles.meta}>{job.industry}</Text>
      <Text style={styles.meta}>{jobMeta(job)}</Text>

      {saved && (
        <Pressable onPress={onTogglePriority} accessibilityRole="button" accessibilityState={{ selected: priority }} style={styles.priority}>
          {({ pressed }) => {
            const c = priority || pressed ? colors.lime : colors.offWhite;
            return (
              <>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill={priority ? colors.lime : "none"} stroke={c} strokeWidth={1.8} strokeLinejoin="round">
                  <Path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z" />
                </Svg>
                <Text style={[styles.priorityText, { color: c }]}>{priority ? "Prioridad" : "Marcar como prioridad"}</Text>
              </>
            );
          }}
        </Pressable>
      )}
    </View>
  );
}

const NOTES = [
  "Toca «Me interesa» para enviar tu postulación.",
  "La empresa ya vio tu interés. Suelen responder en 2 días.",
  "Están revisando tu postulación. Suelen responder en 2 días.",
  "Te contactarán para agendar la entrevista.",
  "¡Felicidades! Revisa los detalles de la oferta.",
];

function Stage({ job, stage }: { job: Job; stage: number }) {
  const labels = [job.invited ? "Te invitaron" : "Te interesa", "Aplicaste", "Entrevista", "Oferta"];
  const n = stage;
  return (
    <View style={{ marginTop: 32 }}>
      <Text style={styles.h2} accessibilityRole="header">Tu postulación</Text>
      <View style={{ marginTop: 10, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <Text style={[styles.stageTitle, { color: n ? colors.lime : colors.offWhite, flexShrink: 1 }]}>{n ? labels[n - 1] : "Aún no te postulas"}</Text>
        <Text style={styles.stageCount}>{n ? `Paso ${n} de 4` : "0 de 4"}</Text>
      </View>
      <Text style={styles.stageNote}>{NOTES[n]}</Text>
      <View style={{ marginTop: 16, flexDirection: "row", gap: 4 }} accessibilityRole="image" accessibilityLabel={n ? `Etapa ${n} de 4: ${labels[n - 1]}` : "Sin postular"}>
        {labels.map((l, i) => (
          <View key={l} style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: i < n ? colors.lime : colors.track }} />
            <Text style={{ fontSize: 11, lineHeight: 14, fontFamily: i === n - 1 ? fonts.bold : fonts.light, color: i < n ? colors.offWhite : colors.placeholder }}>{l}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Section({ title, accent, children }: { title: string; accent?: boolean; children: ReactNode }) {
  return (
    <View style={{ marginTop: 36 }}>
      <Text style={[styles.h2, accent && { color: colors.lime, fontSize: 11 }]} accessibilityRole="header">{title}</Text>
      <View style={{ marginTop: 12 }}>{children}</View>
    </View>
  );
}

function Numbered({ items }: { items: string[] }) {
  return (
    <View style={{ gap: 16 }}>
      {items.map((t, i) => (
        <View key={t} style={{ flexDirection: "row", alignItems: "baseline" }}>
          <Text style={styles.num}>{String(i + 1).padStart(2, "0")}</Text>
          <Text style={[styles.body, { flex: 1, fontSize: 16, lineHeight: 23 }]}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

function PrimaryCta({ label, onPress, flex }: { label: string; onPress: () => void; flex?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.primary, flex && { flex: 1 }, { backgroundColor: pressed ? colors.limeHover : colors.lime }]}>
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

function DeclineDialog({ job, onKeep, onDecline }: { job: Job; onKeep: () => void; onDecline: () => void }) {
  return (
    <Animated.View entering={pop(0, 200)} style={[StyleSheet.absoluteFill, styles.dialogScrim]}>
      <Animated.View entering={pop(0, 350)} style={styles.dialog} accessibilityViewIsModal role="alertdialog">
        {/* Placeholder until the real illustration arrives */}
        <View style={styles.dialogArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={{ fontSize: 32 }}>⚠️</Text></View>
        <Text style={styles.dialogTitle}>¿Rechazar la invitación?</Text>
        <Text style={styles.dialogBody}>
          {job.company} ya no te tendrá en cuenta para {job.title} y no podrás aplicar a esta vacante después.
        </Text>
        <View style={{ marginTop: 22, gap: 10, alignSelf: "stretch" }}>
          <PrimaryCta label="Mejor no, quiero aplicar" onPress={onKeep} />
          <Pressable onPress={onDecline} accessibilityRole="button" style={({ pressed }) => [styles.ghost, { borderColor: "rgba(255,155,133,0.6)" }, pressed && styles.ghostPressed]}>
            <Text style={[styles.ghostText, { color: "#ff9b85" }]}>Sí, rechazar invitación</Text>
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.forest, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  handle: { height: 28, alignItems: "center", justifyContent: "center" },
  handlePill: { width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(245,245,240,0.35)" },

  avatar: { width: 36, height: 36, borderRadius: 10, overflow: "hidden", backgroundColor: colors.offWhite, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: fonts.black, fontSize: 15, color: colors.forest },
  companyLink: { fontFamily: fonts.light, fontSize: 15, color: colors.bodyOnForest, textDecorationLine: "underline", textDecorationColor: "rgba(212,221,212,0.35)" },
  match: { fontFamily: fonts.black, fontSize: 16, letterSpacing: -0.32, color: colors.offWhite },
  title: {
    width: "128%",
    transform: [{ scaleX: 0.78 }],
    transformOrigin: "0 0",
    fontFamily: fonts.black,
    fontSize: 58,
    lineHeight: 50,
    paddingTop: 6,
    letterSpacing: -2,
    textTransform: "uppercase",
    color: colors.offWhite,
  },
  verified: { fontFamily: fonts.semibold, fontSize: 14, color: colors.lime },
  response: { marginTop: 8, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.offWhite },
  meta: { marginTop: 2, fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  priority: { alignSelf: "flex-start", marginTop: 14, marginLeft: -6, height: 40, paddingLeft: 6, paddingRight: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  priorityText: { fontFamily: fonts.semibold, fontSize: 15 },

  invite: { marginTop: 24, padding: 16, borderRadius: 10, backgroundColor: colors.lime },
  inviteTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, color: colors.ink },
  inviteNote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.ink },

  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "48.5%", flexGrow: 1, paddingVertical: 18, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.card, gap: 6 },
  tileValue: { fontFamily: fonts.black, color: colors.offWhite },
  tileLabel: { fontFamily: fonts.light, fontSize: 13, color: colors.bodyOnForest },

  h2: { fontFamily: fonts.light, fontSize: 12, letterSpacing: 2.2, textTransform: "uppercase", color: colors.textMuted },
  stageTitle: { fontFamily: fonts.black, fontSize: 26, lineHeight: 28, letterSpacing: -0.91 },
  stageCount: { fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
  stageNote: { marginTop: 6, fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: colors.textMuted },

  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 26, color: colors.offWhite },
  num: { width: 36, fontFamily: fonts.black, fontSize: 22, letterSpacing: -0.66, color: colors.lime },
  value: { fontFamily: fonts.black, fontSize: 24, lineHeight: 26, letterSpacing: -0.72, color: colors.offWhite },
  life: { marginTop: 36, padding: 20, borderRadius: 12, backgroundColor: colors.card },
  lifeTitle: { fontFamily: fonts.black, fontSize: 16, letterSpacing: -0.32, color: colors.offWhite },
  lifeBody: { marginTop: 10, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: "rgba(245,245,240,0.8)" },

  bar: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.forest, borderTopWidth: 1, borderColor: "rgba(245,245,240,0.10)", paddingTop: 14, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  barInvited: { flexDirection: "column", alignItems: "stretch", gap: 8 },
  primary: { height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  ghost: { height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: colors.offWhite, alignItems: "center", justifyContent: "center" },
  ghostPressed: { backgroundColor: "rgba(245,245,240,0.06)" },
  ghostText: { fontFamily: fonts.bold, fontSize: 15, color: colors.offWhite },
  sent: { flex: 1, height: 52, borderRadius: 16, backgroundColor: colors.card, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },

  dialogScrim: { backgroundColor: "rgba(6,26,8,0.7)", alignItems: "center", justifyContent: "center", padding: 20 },
  dialog: { alignSelf: "stretch", backgroundColor: colors.ink, borderRadius: 16, paddingTop: 28, paddingHorizontal: 24, paddingBottom: 24, alignItems: "center" },
  dialogArt: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  dialogTitle: { marginTop: 18, fontFamily: fonts.black, fontSize: 24, letterSpacing: -0.72, color: colors.offWhite, textAlign: "center" },
  dialogBody: { marginTop: 10, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: "rgba(245,245,240,0.8)", textAlign: "center" },
});
