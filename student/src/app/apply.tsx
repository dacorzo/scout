import * as DocumentPicker from "expo-document-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { showAlert } from "@/lib/alert";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { ChevronLeft } from "@/components/icons";
import { SuccessScreen } from "@/components/SuccessScreen";
import { colors, fonts } from "@/constants/theme";
import { errorMessage } from "@/lib/api";
import { APPLICATION_FORMS, DOC_LABELS, MIN_TEXT, type Question } from "@/lib/applications";
import { refreshAll } from "@/lib/auth";
import { exito } from "@/lib/haptics";
import { fetchApplyForm, sendApplication, uploadDocument, type LiveForm } from "@/lib/live";
import { findJob } from "@/lib/jobs";
import { rise } from "@/lib/motion";
import { store, useStudent } from "@/lib/student-store";


type Doc = null | "busy" | { name: string; size: string; id?: number }; // id: the document in the backend (real accounts)
type FormQuestion = Question & { required: boolean };
type Form = { questions: FormQuestion[]; docs: { key: string; label: string }[] };

/** The backend's questions and documents in the shape this screen draws */
const fromLive = (f: LiveForm): Form => ({
  questions: f.questions.map((q): FormQuestion =>
    q.tipo === "texto_libre"
      ? { id: String(q.id), kind: "text", label: q.label, max: 2000, required: q.required }
      : { id: String(q.id), kind: "choice", label: q.label, options: q.options.map((o) => o.label), stretch: q.tipo === "si_no", required: q.required },
  ),
  docs: f.docs.map((d) => ({ key: d.tipo, label: d.label })),
});

const fmtSize = (bytes?: number) => (bytes ? (bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1e3)} KB`) : "");

/**
 * Completar postulación — the company invited the student and asks for answers and documents.
 * Opened from "Confirmar aplicación" on an invited vacancy (`/apply?id=v10`). No bottom nav.
 */
export default function ApplyScreen() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  // Ana's demo simulates uploads (900ms); a real account opens the phone's file picker
  const demo = student.account === "demo";
  const { id } = useLocalSearchParams<{ id?: string }>();
  const job = id ? findJob(id) : undefined;

  // The CV comes from the profile when there is one
  const profileCv = student.profile.documents.find((d) => d.type === "cv");
  const [docs, setDocs] = useState<Record<string, Doc>>({
    cv: profileCv ? { name: profileCv.name, size: "" } : null,
    carta: null,
    kardex: null,
  });

  // Real accounts: what this company asks for comes from the backend (the invitation's postulación)
  const live = student.account === "live";
  const invite = id ? student.invites[id] : undefined;
  const [liveForm, setLiveForm] = useState<LiveForm | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const pid = invite?.pid;
  useEffect(() => {
    if (!live || !pid) return;
    fetchApplyForm(pid)
      .then((f) => {
        setLiveForm(f);
        // Each document starts as the student's default one of that type, if they have it
        setDocs(Object.fromEntries(f.docs.map((d) => {
          const mine = d.mine.find((m) => m.id === d.defaultId) ?? d.mine[0];
          return [d.tipo, mine ? { name: mine.name, size: "", id: mine.id } : null];
        })));
      })
      .catch((e) => setLoadError(errorMessage(e)));
  }, [live, pid]);
  const demoForm = id ? APPLICATION_FORMS[id] : undefined;
  const form: Form | undefined = live
    ? liveForm
      ? fromLive(liveForm)
      : undefined
    : demoForm && { questions: demoForm.questions.map((q) => ({ ...q, required: true })), docs: demoForm.docs.map((d) => ({ key: d, label: DOC_LABELS[d] })) };

  const [view, setView] = useState<"form" | "sent">("form");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [focused, setFocused] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  if (live && invite && !liveForm) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        {loadError ? <Text style={[styles.sub, { marginTop: 40 }]}>{loadError}</Text> : <ActivityIndicator color={colors.lime} style={{ marginTop: 80 }} accessibilityLabel="Cargando lo que pide la empresa" />}
      </View>
    );
  }
  if (live && liveForm && !liveForm.canApply) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        <Text style={[styles.title, { marginTop: 40 }]}>Ya no puedes aplicar</Text>
        <Text style={styles.sub}>La invitación venció o la vacante ya no recibe aplicaciones.</Text>
      </View>
    );
  }
  if (!job || !form) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        <Text style={[styles.title, { marginTop: 40 }]}>Esta postulación ya no está disponible</Text>
      </View>
    );
  }

  const answered = (q: Question) => {
    const a = answers[q.id] ?? "";
    // The example asks for a few words; real questions only need an answer
    return q.kind === "text" ? a.trim().length >= (live ? 1 : MIN_TEXT) : !!a;
  };
  const checks = [...form.questions.filter((q) => q.required).map(answered), ...form.docs.map((d) => !!docs[d.key] && docs[d.key] !== "busy")];
  const done = checks.filter(Boolean).length;
  const total = checks.length;
  const ready = done === total;

  // File names without accents: "Carta_AnaGarcia.pdf"
  const nameParts = student.profile.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().split(/\s+/);
  const fileFor = (d: string) => `${d === "carta" ? "Carta" : "Kardex"}_${nameParts[0] ?? ""}${nameParts[nameParts.length - 1] ?? ""}.pdf`;

  const upload = async (d: string) => {
    if (docs[d] === "busy") return;
    if (live) {
      // Into the student's documents, then used for this application
      const res = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
      if (res.canceled) return;
      const f = res.assets[0];
      const before = docs[d];
      setDocs((s) => ({ ...s, [d]: "busy" }));
      try {
        const newId = await uploadDocument(d, { uri: f.uri, name: f.name });
        setDocs((s) => ({ ...s, [d]: { name: f.name, size: fmtSize(f.size), id: newId } }));
      } catch (e) {
        setDocs((s) => ({ ...s, [d]: before }));
        showAlert("No pudimos subir tu documento", errorMessage(e));
      }
      return;
    }
    if (demo && d !== "cv") {
      if (docs[d]) return; // already uploaded (demo)
      setDocs((s) => ({ ...s, [d]: "busy" }));
      setTimeout(() => setDocs((s) => ({ ...s, [d]: { name: fileFor(d), size: d === "carta" ? "210 KB" : "480 KB" } })), 900);
      return;
    }
    if (demo) return; // "Cambiar" on the CV is cosmetic in the demo
    const res = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
    if (!res.canceled) setDocs((s) => ({ ...s, [d]: { name: res.assets[0].name, size: fmtSize(res.assets[0].size) } })); // TODO: upload to Supabase Storage
  };

  const send = async () => {
    if (!ready || sending) return;
    if (live && liveForm && invite) {
      // Choices go back as the option's id (sí / no as 1 / 0)
      const byId: Record<number, string> = {};
      for (const q of liveForm.questions) {
        const a = answers[String(q.id)] ?? "";
        byId[q.id] = q.tipo === "texto_libre" ? a : String(q.options.find((o) => o.label === a)?.id ?? "");
      }
      const ids = Object.fromEntries(Object.entries(docs).flatMap(([k, v]) => (v && v !== "busy" && v.id ? [[k, v.id]] : [])));
      setSending(true);
      try {
        await sendApplication(invite.pid, liveForm, byId, ids);
      } catch (e) {
        setSending(false);
        showAlert("No pudimos enviar tu postulación", errorMessage(e));
        return;
      }
      setSending(false);
      exito();
      store.submitApplication(job.id, answers);
      void refreshAll({ feed: false });
      setView("sent");
      return;
    }
    exito();
    store.submitApplication(job.id, answers);
    setView("sent");
  };

  if (view === "sent") {
    return (
      <SuccessScreen
        title="¡Postulación enviada!"
        message={`${job.company} ya tiene tus respuestas y documentos. Suelen responder en 2\u00a0días.`}
        primary={{ label: "Ver mis postulaciones", onPress: () => router.navigate("/saved") }}
        secondary={{ label: "Volver al inicio", onPress: () => router.navigate("/home") }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24, paddingBottom: 130 + insets.bottom }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View entering={rise(0, 450)}>
            <View style={styles.headerRow}>
              <BackArrow onPress={back} />
              <Text style={styles.count}>{done} de {total} listos</Text>
            </View>
            <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: done }} accessibilityLabel="Avance de la postulación">
              <View style={[styles.fill, { width: `${Math.round((done / total) * 100)}%` }]} />
            </View>

            <Text style={styles.eyebrow}>{job.company} · Te invitaron</Text>
            <Text style={styles.title} accessibilityRole="header">Completa tu postulación</Text>
            <Text style={styles.sub}>{job.title}. La empresa pide estas respuestas y documentos.</Text>

            <Text style={styles.section}>Preguntas de la empresa</Text>
            <View style={{ gap: 10 }}>
              {form.questions.map((q, i) => (
                <View key={q.id} style={styles.qCard}>
                  <Text style={styles.qLabel} nativeID={`q-${q.id}`}>{i + 1}. {q.label}{!q.required ? " (opcional)" : ""}</Text>
                  {q.kind === "text" ? (
                    <>
                      <TextInput
                        value={answers[q.id] ?? ""}
                        onChangeText={(t) => setAnswers((a) => ({ ...a, [q.id]: t }))}
                        maxLength={q.max}
                        multiline
                        placeholder="Escribe tu respuesta…"
                        placeholderTextColor={colors.placeholder}
                        selectionColor={colors.lime}
                        keyboardAppearance="dark"
                        textAlignVertical="top"
                        onFocus={() => setFocused(q.id)}
                        onBlur={() => setFocused(null)}
                        aria-labelledby={`q-${q.id}`}
                        style={[styles.textarea, Platform.OS === "web" && ({ outlineStyle: "none" } as object), focused === q.id && { borderColor: colors.lime }]}
                      />
                      <Text style={styles.chars}>{(answers[q.id] ?? "").length}/{q.max}</Text>
                    </>
                  ) : (
                    <View style={styles.options}>
                      {q.options.map((o) => {
                        const on = answers[q.id] === o;
                        return (
                          <Pressable
                            key={o}
                            onPress={() => setAnswers((a) => ({ ...a, [q.id]: o }))}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on }}
                            aria-pressed={on}
                            style={[styles.option, q.stretch && { flex: 1 }, on && styles.optionOn]}
                          >
                            <Text style={[styles.optionText, on && styles.optionTextOn]}>{o}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              ))}
            </View>

            <Text style={styles.section}>Documentos requeridos</Text>
            <View style={{ gap: 10 }}>
              {form.docs.map(({ key: d, label }) => {
                const doc = docs[d];
                const isDone = !!doc && doc !== "busy";
                const meta =
                  doc === "busy"
                    ? "Subiendo…"
                    : !doc
                      ? "PDF, máx. 5 MB"
                      : d === "cv" && profileCv && doc.name === profileCv.name
                        ? `De tu perfil · ${doc.name}`
                        : [doc.name, doc.size].filter(Boolean).join(" · ");
                const cta = doc === "busy" ? "…" : !doc ? "Subir" : d === "cv" ? "Cambiar" : "Listo ✓";
                return (
                  <Pressable
                    key={d}
                    onPress={() => upload(d)}
                    accessibilityRole="button"
                    accessibilityLabel={`${label}. ${meta}. ${cta.replace(" ✓", "")}`}
                    style={({ pressed }) => [styles.doc, isDone ? styles.docDone : styles.docEmpty, pressed && { opacity: 0.85 }]}
                  >
                    <View style={[styles.docIcon, isDone && { backgroundColor: colors.lime }]}>
                      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={isDone ? colors.forest : colors.offWhite} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
                        <Path d={isDone ? "M5 12l5 5 9-10" : "M12 19V5M5 12l7-7 7 7"} />
                      </Svg>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.docName}>{label}</Text>
                      <Text style={styles.docMeta}>{meta}</Text>
                    </View>
                    <Text style={[styles.docCta, isDone && { color: colors.lime }]}>{cta}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Sticky submit over a fade */}
      <View style={[styles.bar, { paddingBottom: Math.max(28, insets.bottom + 8) }]} pointerEvents="box-none">
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="barfade" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0" stopColor={colors.forest} stopOpacity={1} />
              <Stop offset="0.7" stopColor={colors.forest} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.forest} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#barfade)" />
        </Svg>
        <Pressable
          onPress={send}
          disabled={!ready}
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready }}
          style={({ pressed }) => [styles.submit, { backgroundColor: pressed ? colors.limeHover : colors.lime }, !ready && { opacity: 0.4 }]}
        >
          <Text style={styles.submitText}>{sending ? "Enviando…" : ready ? "Enviar postulación" : `Faltan ${total - done} por completar`}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function BackArrow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Regresar" hitSlop={8} style={({ pressed }) => [styles.back, pressed && { backgroundColor: "rgba(245,245,240,0.08)" }]}>
      <ChevronLeft size={24} color={colors.offWhite} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { width: 44, height: 44, borderRadius: 22, marginLeft: -10, alignItems: "center", justifyContent: "center" },
  count: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textMuted },
  track: { marginTop: 8, height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3, backgroundColor: colors.lime },

  eyebrow: { marginTop: 20, fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
  title: { marginTop: 4, fontFamily: fonts.black, fontSize: 30, lineHeight: 32, letterSpacing: -1.05, color: colors.offWhite },
  sub: { marginTop: 10, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.bodyOnForest },
  section: { marginTop: 28, marginBottom: 12, fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.8, textTransform: "uppercase", color: colors.lime },

  qCard: { padding: 18, borderRadius: 20, backgroundColor: colors.card },
  qLabel: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.offWhite },
  textarea: {
    marginTop: 10,
    minHeight: 96,
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.cardRaised,
    backgroundColor: colors.fieldBg,
    color: colors.offWhite,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 21,
  },
  chars: { marginTop: 6, alignSelf: "flex-end", fontFamily: fonts.light, fontSize: 12, color: colors.placeholder },
  options: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { height: 46, paddingHorizontal: 16, borderRadius: 23, borderWidth: 1.5, borderColor: colors.cardRaised, alignItems: "center", justifyContent: "center" },
  optionOn: { backgroundColor: colors.lime, borderColor: colors.lime },
  optionText: { fontFamily: fonts.regular, fontSize: 15, color: colors.offWhite },
  optionTextOn: { fontFamily: fonts.bold, color: colors.ink },

  doc: { borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 14 },
  docEmpty: { borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(245,245,240,0.3)" },
  docDone: { borderWidth: 1.5, borderColor: "rgba(171,235,104,0.5)", backgroundColor: colors.card },
  docIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "rgba(245,245,240,0.08)", alignItems: "center", justifyContent: "center" },
  docName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20, color: colors.offWhite },
  docMeta: { marginTop: 2, fontFamily: fonts.light, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  docCta: { fontFamily: fonts.bold, fontSize: 14, color: colors.offWhite },

  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 28, paddingHorizontal: 24 },
  submit: { height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  submitText: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },


});
