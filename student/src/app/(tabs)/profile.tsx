import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { showAlert } from "@/lib/alert";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { BottomSheet } from "@/components/BottomSheet";
import { DocsEditor } from "@/components/DocsEditor";
import { useDocumentPreview } from "@/components/DocumentPreview";
import { EditProfileSheet } from "@/components/EditProfileSheet";
import { RefreshScroll } from "@/components/RefreshScroll";
import { StudentJobSheet } from "@/components/StudentJobSheet";
import { colors, fonts } from "@/constants/theme";
import { rise } from "@/lib/motion";
import { LEVELS, profileCompletion, rangeLabel, type Profile, type ProfileDoc, type SkillLevel } from "@/lib/profile-data";
import { errorMessage } from "@/lib/api";
import { logOut, refreshAll, refreshMatches } from "@/lib/auth";
import { findJob } from "@/lib/jobs";
import { saveProfile, uploadProfileImage } from "@/lib/live";
import { SUPER_LIKES_PER_WEEK, isPriority, savedIds, store, superLikesLeft, useStudent, type StudentState } from "@/lib/student-store";

/** Vacancies the student marked as prioridad (Super like), newest first */
const priorityIds = (s: StudentState) =>
  [...new Set([...Object.keys(s.saved), ...Object.keys(s.apps)])]
    .filter((id) => isPriority(s, id) && !s.declined.includes(id) && !s.closed.includes(id))
    .sort((a, b) => (s.apps[b]?.at ?? s.saved[b]?.at ?? 0) - (s.apps[a]?.at ?? s.saved[a]?.at ?? 0));

// Real accounts: one save at a time, so quick edits reach the backend in order
let saving: Promise<unknown> = Promise.resolve();

/** Saves the profile to the backend (the screen already shows it) and brings back what the backend kept */
function persist(prev: Profile, next: Profile) {
  saving = saving
    .then(() => saveProfile(prev, next))
    .then(({ profile, warnings }) => {
      store.setProfile({ profile });
      if (warnings.length) showAlert("Guardamos tu perfil, con un detalle", warnings.join("\n"));
      void refreshMatches(); // a new skill or modalidad changes every match
    })
    .catch((e) => {
      store.setProfile({ profile: prev });
      showAlert("No pudimos guardar tus cambios", errorMessage(e));
    });
}

const COVER_H = 340; // cover photo / gradient behind the hero
const GUTTER = 16;

/** Perfil — Student: the profile as employers see it, in one scroll. */
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  // The profile lives in the student store (Inicio reads its completion too); edits last the session
  const { profile: p, photo, cover } = student;
  const completion = profileCompletion(p, photo, cover).pct;
  const [menu, setMenu] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false); // "Editar" on Documentos
  const { preview, viewer } = useDocumentPreview();
  const [editOpen, setEditOpen] = useState(false);
  const [prioritiesOpen, setPrioritiesOpen] = useState(false);
  const [openJob, setOpenJob] = useState<string | null>(null);
  // Opening a vacancy from the Prioridades sheet waits until the sheet has closed
  const afterPriorities = useRef<(() => void) | null>(null);
  // "Completar" on Inicio lands here with ?edit=1, which also opens Editar perfil
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = editOpen || edit === "1";
  const setEditing = (open: boolean) => {
    setEditOpen(open);
    if (!open && edit) router.setParams({ edit: undefined });
  };
  const openEdit = () => setEditing(true);
  // What to do once the ⋮ menu has fully closed (opening a modal before that freezes iOS)
  const afterMenu = useRef<(() => void) | null>(null);
  const fromMenu = (action: () => void) => {
    afterMenu.current = action;
    setMenu(false);
  };

  const active = Object.keys(student.apps).filter((id) => !student.declined.includes(id)).length;
  const saved = savedIds(student).length;

  const pickCover = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [16, 9], quality: 0.8 });
    if (res.canceled) return;
    store.setProfile({ cover: res.assets[0].uri });
    if (student.account === "live") uploadProfileImage("portada", res.assets[0].uri).catch((e) => showAlert("No pudimos subir tu portada", errorMessage(e)));
  };

  let n = 0; // entrance stagger
  const enter = () => rise(n++ * 40, 450);

  return (
    <View style={styles.screen}>
      <RefreshScroll onRefresh={() => refreshAll({ feed: false })} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* ── Cover ── */}
        <View style={[StyleSheet.absoluteFill, { height: COVER_H }]} pointerEvents="none">
          {cover && <Image source={{ uri: cover }} contentFit="cover" style={StyleSheet.absoluteFill} />}
          <Svg width="100%" height={COVER_H} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="cover" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={cover ? colors.forest : "#2c5e31"} stopOpacity={cover ? 0 : 0.55} />
                <Stop offset="0.55" stopColor={colors.forest} stopOpacity={cover ? 0.35 : 0.3} />
                <Stop offset="1" stopColor={colors.forest} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height={COVER_H} fill="url(#cover)" />
          </Svg>
        </View>

        <View style={[styles.coverBar, { paddingTop: Math.max(49, insets.top + 6) }]}>
          <Pressable onPress={pickCover} accessibilityRole="button" style={({ pressed }) => [styles.coverPill, pressed && { backgroundColor: "rgba(13,13,13,0.75)" }]}>
            <Text style={styles.coverPillText}>Cambiar portada</Text>
          </Pressable>
          <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Más opciones" style={({ pressed }) => [styles.dots, pressed && { backgroundColor: "rgba(13,13,13,0.75)" }]}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill={colors.offWhite}>
              <Circle cx={12} cy={5} r={2} /><Circle cx={12} cy={12} r={2} /><Circle cx={12} cy={19} r={2} />
            </Svg>
          </Pressable>
        </View>

        {/* ── Hero ── */}
        <Animated.View entering={enter()} style={styles.hero}>
          {completion < 100 && (
            <View style={styles.sticker}>
              <Text style={styles.stickerText}>Perfil {completion}% completo</Text>
            </View>
          )}
          <View style={styles.ring}>
            <View style={styles.avatar}>
              {photo ? <Image source={{ uri: photo }} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Text style={styles.initials}>{p.initials}</Text>}
            </View>
          </View>
          <Text style={styles.name} accessibilityRole="header">{p.name}</Text>
          <Text style={styles.school}>{p.university} · {p.major}</Text>
          <Text style={styles.semester}>{p.semester}</Text>
          {p.bio ? <Text style={styles.bio}>{p.bio}</Text> : null}
        </Animated.View>

        {/* ── Stats ── */}
        <Animated.View entering={enter()} style={styles.grid}>
          <Tile value={active} label="Postulaciones activas" lime />
          <Tile value={saved} label="Vacantes guardadas" />
          <Tile value={`${completion}%`} label="Perfil completo" />
          <Tile value={superLikesLeft(student)} label="Prioridades disponibles esta semana" onPress={() => setPrioritiesOpen(true)} />
        </Animated.View>

        {/* ── Sobre mí ── */}
        <Animated.View entering={enter()} style={styles.about}>
          <View style={styles.quote}>
            <Svg width={38} height={26} viewBox="0 0 38 26">
              <Path d="M9 0h9l-8 26H0z M28 0h10l-9 26h-9z" fill={colors.lime} />
            </Svg>
          </View>
          <Label>Sobre mí</Label>
          {p.bioLong ? (
            <Text style={styles.aboutText}>{p.bioLong}</Text>
          ) : (
            <AddPrompt text="Cuéntales a las empresas quién eres, qué te mueve y qué buscas." onPress={openEdit} />
          )}
        </Animated.View>

        {/* ── Documentos ── */}
        <Animated.View entering={enter()} style={{ marginTop: 32 }}>
          <View style={styles.labelRow}>
            <Label>Documentos</Label>
            <Pressable onPress={() => setDocsOpen(true)} accessibilityRole="button" accessibilityLabel="Editar documentos" hitSlop={10}>
              {({ pressed }) => <Text style={[styles.labelLink, pressed && { textDecorationLine: "underline" }]}>Editar</Text>}
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 12 }}>
            {p.documents.map((d) => (
              <Pressable
                key={d.id}
                // Opens the PDF (viewer on iOS, PDF app on Android) or the link in the browser
                onPress={() => preview(d)}
                accessibilityRole="button"
                accessibilityLabel={`${d.tag}: ${d.name}`}
                style={({ pressed }) => [styles.doc, pressed && { backgroundColor: colors.cardPressed }]}
              >
                <DocPreview dark={d.type === "link"} />
                <View style={styles.docFooter}>
                  <Text style={styles.docName} numberOfLines={1}>{d.name}</Text>
                  <Text style={[styles.docTag, d.isDefault && { color: colors.lime }]} numberOfLines={2}>{d.tag}</Text>
                </View>
              </Pressable>
            ))}
            {!p.documents.some((d) => d.type === "cv") && <AddPrompt card text="Sube tu CV" onPress={() => setDocsOpen(true)} />}
          </ScrollView>
        </Animated.View>

        {/* ── Experiencia ── */}
        <Animated.View entering={enter()} style={styles.section}>
          <Label>Experiencia</Label>
          {p.experience.length === 0 && <AddPrompt text="Agrega prácticas, trabajos, proyectos o voluntariados." onPress={openEdit} />}
          {p.experience.map((e, i) => {
            const last = i === p.experience.length - 1;
            return (
              <View key={e.id} style={{ flexDirection: "row", gap: 14 }}>
                <View style={{ width: 18, alignItems: "center" }}>
                  <View style={[styles.dot, e.current ? styles.dotCurrent : null]}>{e.current && <View style={styles.dotCore} />}</View>
                  {!last && <View style={styles.timeline} />}
                </View>
                <View style={{ flex: 1, minWidth: 0, paddingBottom: last ? 0 : 22 }}>
                  {e.period ? <Text style={[styles.period, { color: e.current ? colors.lime : colors.offWhite }]}>{e.period}</Text> : null}
                  <Text style={[styles.expCompany, !e.period && { marginTop: 4 }]}>{e.company}</Text>
                  <Text style={styles.expRole}>{[e.role, rangeLabel(e.start, e.end, e.current)].filter(Boolean).join(" · ")}</Text>
                  {e.desc ? <Text style={styles.expDesc}>{e.desc}</Text> : null}
                </View>
              </View>
            );
          })}
        </Animated.View>

        {/* ── Intereses + preferencias ── */}
        <Animated.View entering={enter()} style={styles.section}>
          <Label>Intereses</Label>
          {p.intereses.length === 0 && <AddPrompt text="Elige hasta 3 áreas que te interesan." onPress={openEdit} />}
          {p.intereses.map((s, i) => (
            <Text key={s} style={[styles.interest, { color: i === 0 ? colors.lime : colors.offWhite }]}>{s}</Text>
          ))}
          <View style={styles.prefs}>
            {(
              [
                ["Tipo de puesto", p.preferences.tipoPuesto],
                ["Modalidad", p.preferences.modalidad],
                ["Ciudades", p.preferences.ciudad],
                ["Disponible", p.preferences.disponible],
              ] as const
            ).map(([label, value], i) => (
              <View key={label} style={[styles.pref, i % 2 === 0 ? styles.prefLeft : styles.prefRight]}>
                <Text style={styles.prefLabel}>{label}</Text>
                <Text style={[styles.prefValue, !value && { color: colors.placeholder }]}>{value || "—"}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        {/* ── Habilidades ── */}
        <Animated.View entering={enter()} style={styles.section}>
          <Label>Habilidades</Label>
          {p.skills.tecnicas.length + p.skills.blandas.length === 0 && <AddPrompt text="Agrega al menos 3 habilidades para mejorar tu match." onPress={openEdit} />}
          {p.skills.tecnicas.length > 0 && <Text style={styles.skillGroup}>Técnicas</Text>}
          {p.skills.tecnicas.map((s) => <SkillRow key={s.name} {...s} />)}
          {p.skills.blandas.length > 0 && <Text style={[styles.skillGroup, { marginTop: 20 }]}>Blandas</Text>}
          {p.skills.blandas.map((s) => <SkillRow key={s.name} {...s} />)}
        </Animated.View>
      </RefreshScroll>

      <BottomSheet open={docsOpen} onClose={() => setDocsOpen(false)} label="Documentos">
        <View style={{ paddingBottom: 8, gap: 14 }}>
          <Text style={styles.sheetTitle} accessibilityRole="header">Documentos</Text>
          <DocsEditor
            docs={p.documents}
            onChange={(documents: ProfileDoc[]) => {
              const next = { ...p, documents };
              store.setProfile({ profile: next });
              if (student.account === "live") persist(p, next);
            }}
          />
        </View>
      </BottomSheet>
      {viewer}

      <BottomSheet
        open={menu}
        onClose={() => setMenu(false)}
        onClosed={() => {
          afterMenu.current?.();
          afterMenu.current = null;
        }}
        label="Opciones del perfil"
      >
        <View style={{ paddingBottom: 8 }}>
          <MenuItem label="Editar perfil" onPress={() => fromMenu(() => setEditing(true))} />
          <MenuItem label="Cambiar portada" onPress={() => fromMenu(() => void pickCover())} />
          <MenuItem
            label="Cerrar sesión"
            danger
            onPress={() =>
              fromMenu(() => {
                router.replace("/");
                void logOut(); // after leaving, so the tabs don't flash an empty account
              })
            }
          />
        </View>
      </BottomSheet>

      <BottomSheet
        open={prioritiesOpen}
        onClose={() => setPrioritiesOpen(false)}
        onClosed={() => {
          afterPriorities.current?.();
          afterPriorities.current = null;
        }}
        label="Prioridades"
      >
        <View style={{ paddingBottom: 8, gap: 6 }}>
          <Text style={styles.sheetTitle} accessibilityRole="header">Prioridades</Text>
          <Text style={styles.sheetNote}>
            Te quedan {superLikesLeft(student)} de {SUPER_LIKES_PER_WEEK} esta semana. Una prioridad (Super like) pone tu interés hasta arriba para la empresa.
          </Text>
          {priorityIds(student).length === 0 ? (
            <Text style={[styles.sheetNote, { marginTop: 10 }]}>Aún no marcas ninguna vacante como prioridad. Toca la estrella en Descubrir para hacerlo.</Text>
          ) : (
            priorityIds(student).map((id) => {
              const job = findJob(id);
              if (!job) return null;
              return (
                <Pressable
                  key={id}
                  onPress={() => {
                    afterPriorities.current = () => setOpenJob(id);
                    setPrioritiesOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${job.title}, ${job.company}, ${job.match}% de match`}
                  style={({ pressed }) => [styles.priorityRow, pressed && { opacity: 0.6 }]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.priorityTitle} numberOfLines={2}>{job.title}</Text>
                    <Text style={styles.priorityMeta} numberOfLines={1}>{job.company}</Text>
                  </View>
                  <Text style={styles.priorityMatch}>{job.match}%</Text>
                </Pressable>
              );
            })
          )}
        </View>
      </BottomSheet>
      <StudentJobSheet jobId={openJob} onClose={() => setOpenJob(null)} onOpenJob={setOpenJob} />

      {editing && (
        <EditProfileSheet
          value={{ profile: p, photo, cover }}
          onClose={() => setEditing(false)}
          onSave={(v) => {
            store.setProfile(v);
            setEditing(false);
            if (student.account === "live") persist(p, v.profile);
            // Real accounts: a newly picked photo or cover (a local file) goes to the backend
            if (student.account === "live") {
              const changed = ([["foto", v.photo, photo], ["portada", v.cover, cover]] as const).filter(([, next, prev]) => next && next !== prev && next.startsWith("file:"));
              for (const [cual, uri] of changed)
                uploadProfileImage(cual, uri!).catch((e) => showAlert(cual === "foto" ? "No pudimos subir tu foto" : "No pudimos subir tu portada", errorMessage(e)));
            }
          }}
        />
      )}
    </View>
  );
}

/* ── Pieces ─────────────────────────────────────────────────────── */

/** Empty section: a line of guidance and "Agregar", which opens Editar perfil */
function AddPrompt({ text, onPress, card }: { text: string; onPress: () => void; card?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint="Abre Editar perfil"
      // card: sits in the sideways Documentos row, same width as a document
      style={({ pressed }) => [styles.prompt, card && styles.promptCard, pressed && { borderColor: colors.lime }]}
    >
      <Text style={styles.promptText}>{text}</Text>
      <Text style={styles.promptCta}>Agregar</Text>
    </Pressable>
  );
}

function Label({ children }: { children: string }) {
  return <Text style={styles.label} accessibilityRole="header">{children}</Text>;
}

function Tile({ value, label, lime, onPress }: { value: number | string; label: string; lime?: boolean; onPress?: () => void }) {
  const body = (
    <>
      <Text style={[styles.tileValue, { color: lime ? colors.ink : colors.offWhite }]}>{value}</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 8 }}>
        <Text style={[styles.tileLabel, { flex: 1, color: lime ? colors.ink : colors.textMuted }]}>{label}</Text>
        {onPress && <Text style={styles.tileMore}>Ver</Text>}
      </View>
    </>
  );
  if (!onPress)
    return (
      <View style={[styles.tile, { backgroundColor: lime ? colors.lime : colors.card }]} accessible accessibilityLabel={`${value} ${label}`}>
        {body}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label}. Ver cuáles`}
      style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? colors.cardPressed : colors.card }]}
    >
      {body}
    </Pressable>
  );
}

/** Miniature page standing in for the document's first page */
function DocPreview({ dark }: { dark?: boolean }) {
  const line = dark ? "#3f6b43" : "#c9cec9";
  return (
    <View style={[styles.paper, { backgroundColor: dark ? colors.fieldBg : colors.offWhite }]}>
      <View style={{ width: "62%", height: 6, borderRadius: 3, backgroundColor: dark ? colors.lime : colors.forest }} />
      <View style={{ width: "34%", height: 4, borderRadius: 2, backgroundColor: line, marginTop: 6 }} />
      <View style={{ marginTop: 14, gap: 6 }}>
        {[78, 68, 72, 90, 70, 74].map((w, i) => (
          <View key={i} style={{ width: `${w}%`, height: 3, borderRadius: 1.5, backgroundColor: line }} />
        ))}
      </View>
    </View>
  );
}

function SkillRow({ name, level }: { name: string; level: SkillLevel }) {
  return (
    <View style={styles.skillRow} accessible accessibilityLabel={`${name}: ${LEVELS[level - 1]}`}>
      <Text style={styles.skillName}>{name}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={styles.skillLevel}>{LEVELS[level - 1]}</Text>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {Array.from({ length: 3 }, (_, i) => (
            <View key={i} style={{ width: 16, height: 6, borderRadius: 3, backgroundColor: i < level ? colors.lime : colors.track }} />
          ))}
        </View>
      </View>
    </View>
  );
}

function MenuItem({ label, note, danger, onPress }: { label: string; note?: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.menuItem, pressed && { opacity: 0.6 }]}>
      <Text style={[styles.menuText, danger && { color: "#ff9b85" }]}>{label}</Text>
      {note ? <Text style={styles.menuNote}>{note}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },

  coverBar: { paddingHorizontal: GUTTER, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  coverPill: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: "rgba(13,13,13,0.55)", justifyContent: "center" },
  coverPillText: { fontFamily: fonts.bold, fontSize: 14, color: colors.offWhite },
  dots: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(13,13,13,0.55)", alignItems: "center", justifyContent: "center" },

  hero: { marginTop: 128, alignItems: "center", paddingHorizontal: 24 },
  sticker: { zIndex: 2, marginBottom: -6, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 6, backgroundColor: colors.lime, transform: [{ rotate: "-3deg" }] },
  stickerText: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  ring: { width: 120, height: 120, borderRadius: 60, borderWidth: 3, borderColor: colors.lime, alignItems: "center", justifyContent: "center" },
  avatar: { width: 106, height: 106, borderRadius: 53, overflow: "hidden", backgroundColor: colors.forestDeep, alignItems: "center", justifyContent: "center" },
  initials: { fontFamily: fonts.black, fontSize: 44, letterSpacing: -1.8, color: colors.offWhite },
  name: { marginTop: 20, fontFamily: fonts.black, fontSize: 22, letterSpacing: -0.66, color: colors.offWhite },
  school: { marginTop: 4, fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
  semester: { marginTop: 2, fontFamily: fonts.light, fontSize: 13, color: colors.placeholder },
  bio: { marginTop: 20, maxWidth: 300, fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.offWhite, textAlign: "center" },

  grid: { marginTop: 32, paddingHorizontal: GUTTER, flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { width: "47%", flexGrow: 1, minHeight: 133, borderRadius: 16, paddingTop: 22, paddingBottom: 18, paddingHorizontal: 16, justifyContent: "space-between" },
  tileValue: { fontFamily: fonts.black, fontSize: 48, lineHeight: 50, letterSpacing: -1.92 },
  tileLabel: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 17 },

  about: { marginTop: 40, marginHorizontal: GUTTER, paddingTop: 26, paddingHorizontal: 20, paddingBottom: 24, borderRadius: 16, borderWidth: 1, borderColor: colors.fieldBorder },
  quote: { position: "absolute", top: -14, left: 22, paddingHorizontal: 8, backgroundColor: colors.forest },
  aboutText: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 24, color: colors.offWhite },

  label: { marginBottom: 14, fontFamily: fonts.light, fontSize: 12, letterSpacing: 2.2, textTransform: "uppercase", color: colors.textMuted },
  section: { marginTop: 36, paddingHorizontal: GUTTER },

  doc: { width: 120, padding: 9, borderRadius: 14, backgroundColor: colors.card },
  paper: { height: 118, borderRadius: 6, paddingTop: 12, paddingHorizontal: 11, overflow: "hidden" },
  docFooter: { paddingTop: 10, paddingHorizontal: 3, paddingBottom: 4, minHeight: 56 },
  docName: { fontFamily: fonts.bold, fontSize: 13, color: colors.offWhite },
  docTag: { marginTop: 2, fontFamily: fonts.regular, fontSize: 11, lineHeight: 14, color: colors.textMuted },

  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.lime, alignItems: "center", justifyContent: "center", marginTop: 7 },
  dotCurrent: { borderWidth: 2.5 },
  dotCore: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.lime },
  timeline: { flex: 1, width: 2, borderRadius: 1, marginTop: 4, marginBottom: -4, backgroundColor: colors.fieldBorder },
  period: { fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: -1.12 },
  expCompany: { marginTop: 6, fontFamily: fonts.bold, fontSize: 16, color: colors.offWhite },
  expRole: { marginTop: 2, fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },
  expDesc: { marginTop: 4, fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: colors.textMuted },

  interest: { fontFamily: fonts.black, fontSize: 32, lineHeight: 34, letterSpacing: -0.96 },
  prefs: { marginTop: 22, flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderColor: colors.fieldBorder },
  pref: { width: "50%", paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.fieldBorder },
  prefLeft: { borderRightWidth: 1, paddingRight: 12 },
  prefRight: { paddingLeft: 16 },
  prefLabel: { marginBottom: 4, fontFamily: fonts.light, fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: colors.textMuted },
  prefValue: { fontFamily: fonts.black, fontSize: 17, letterSpacing: -0.34, color: colors.offWhite },

  skillGroup: { fontFamily: fonts.bold, fontSize: 14, color: colors.lime },
  skillRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.hairline },
  skillName: { fontFamily: fonts.regular, fontSize: 16, color: colors.offWhite },
  skillLevel: { fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },

  labelRow: { paddingHorizontal: GUTTER, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  labelLink: { fontFamily: fonts.bold, fontSize: 14, color: colors.lime },
  sheetNote: { fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  priorityRow: { paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.hairline, flexDirection: "row", alignItems: "center", gap: 12 },
  priorityTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.offWhite },
  priorityMeta: { marginTop: 2, fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  priorityMatch: { fontFamily: fonts.black, fontSize: 16, color: colors.lime },
  tileMore: { fontFamily: fonts.bold, fontSize: 13, color: colors.lime },
  sheetTitle: { fontFamily: fonts.black, fontSize: 26, letterSpacing: -0.78, color: colors.offWhite },
  prompt: { flex: 1, minWidth: 280, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.fieldBorder, flexDirection: "row", alignItems: "center", gap: 12 },
  promptCard: { flex: 0, minWidth: 0, width: 150, flexDirection: "column", alignItems: "flex-start", justifyContent: "space-between" },
  promptText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  promptCta: { fontFamily: fonts.bold, fontSize: 14, color: colors.lime },
  menuItem: { paddingVertical: 16, borderBottomWidth: 1, borderColor: colors.hairline, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  menuText: { fontFamily: fonts.semibold, fontSize: 17, color: colors.offWhite },
  menuNote: { fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
});
