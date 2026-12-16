import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFrameDimensions } from "@/components/WebFrame";
import { GestureDetector, GestureHandlerRootView, useCompetingGestures, usePanGesture, useTapGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { DocsEditor } from "@/components/DocsEditor";
import { CityPicker } from "@/components/CityPicker";
import { HiddenPaySwitch, PriorityList } from "@/components/PriorityList";
import { Field, OptionSheet, SelectField } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";
import { EASE_OUT } from "@/lib/motion";
import { fetchAreas } from "@/lib/live";
import { LEVELS, MONTH_NAMES, periodOf, rangeLabel, type Experience, type Profile, type SkillLevel } from "@/lib/profile-data";
import { activas, ordenDe } from "@/lib/priorities";
import { useStudent } from "@/lib/student-store";

const AREAS = ["Finanzas", "Tecnología", "Marketing", "Consultoría", "Sostenibilidad", "Datos y analítica", "Diseño", "Operaciones"];
const MODES = ["Híbrido", "Remoto", "Presencial"];
const JOB_TYPES = ["Prácticas", "Medio tiempo", "Tiempo completo", "Proyecto"];
const HOURS = ["Menos de 10", "10–20", "20–30", "30–40", "40 o más"].map((h) => `${h} h/sem`);
const SEMESTERS = Array.from({ length: 10 }, (_, i) => `${i + 1}.° semestre`);
const MAX_AREAS = 3;
const BIO_MAX = 100;
const ABOUT_MAX = 600;
const CLOSE_EASE = Easing.bezier(0.5, 0, 0.75, 0.3);
const SETTLE_EASE = Easing.bezier(0.2, 0.85, 0.25, 1);

export type ProfileEdit = { profile: Profile; photo: string | null; cover: string | null };

const initialsOf = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
};

/**
 * Editar perfil: full-height sheet over Perfil. Edits a copy; "Guardar cambios" hands it back.
 * Drag the handle down (or tap it) to close without saving.
 */
export function EditProfileSheet({ value, onClose, onSave }: { value: ProfileEdit; onClose: () => void; onSave: (v: ProfileEdit) => void }) {
  const insets = useSafeAreaInsets();
  const { height } = useFrameDimensions();

  // ── Form state (a copy of the profile) ──
  const p = value.profile;
  const [name, setName] = useState(p.name);
  const [uni, setUni] = useState(p.university);
  const [major, setMajor] = useState(p.major);
  const [sem, setSem] = useState(p.semester);
  const [bio, setBio] = useState(p.bio);
  const [about, setAbout] = useState(p.bioLong);
  const [areas, setAreas] = useState(p.intereses);
  const [modes, setModes] = useState(p.preferences.modalidad.split(" · ").filter(Boolean));
  const [cities, setCities] = useState(p.preferences.ciudad);
  const [jobTypes, setJobTypes] = useState(p.preferences.tipoPuesto.split(" · ").filter(Boolean));
  const [hours, setHours] = useState(p.preferences.disponible);
  // Orden de las preferencias: sólo se guarda si lo mueve (sin mover, se queda como estaba)
  const [prio, setPrio] = useState(p.prioridades ?? []);
  const [prioMoved, setPrioMoved] = useState(false);
  const [salary, setSalary] = useState(p.salary ?? "");
  const [ignorePay, setIgnorePay] = useState(p.ignoreHiddenPay ?? false);
  const [experience, setExperience] = useState(p.experience);
  const [docs, setDocs] = useState(p.documents);
  const [tech, setTech] = useState(p.skills.tecnicas);
  const [soft, setSoft] = useState(p.skills.blandas);
  const [photo, setPhoto] = useState(value.photo);
  const [cover, setCover] = useState(value.cover);
  const [picker, setPicker] = useState<null | { title: string; options: string[]; value: string; onSelect: (v: string) => void }>(null);

  // Real accounts pick from the backend's areas (their names are what the profile holds)
  const live = useStudent().account === "live";
  const [areaOptions, setAreaOptions] = useState<string[]>(AREAS);
  useEffect(() => {
    if (!live) return;
    fetchAreas()
      .then((list) => list.length && setAreaOptions(list))
      .catch(() => null);
  }, [live]);
  const shownAreas = [...areaOptions, ...areas.filter((a) => !areaOptions.includes(a))];

  // ── Sheet motion: slide up, smooth ease (no spring), drag the handle to dismiss ──
  const shown = useSharedValue(0);
  const dragY = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(1, { duration: 500, easing: EASE_OUT }));
  }, [shown]);
  const close = (then: () => void = onClose) =>
    shown.set(
      withTiming(0, { duration: 340, easing: CLOSE_EASE }, (done) => {
        "worklet";
        if (done) scheduleOnRN(then);
      }),
    );
  const pan = usePanGesture({
    minDistance: 4,
    onUpdate: (e) => {
      "worklet";
      dragY.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      "worklet";
      if (e.translationY > 120) scheduleOnRN(close);
      else dragY.set(withTiming(0, { duration: 260, easing: SETTLE_EASE }));
    },
  });
  const tap = useTapGesture({ runOnJS: true, onActivate: () => close() });
  const handle = useCompetingGestures(pan, tap);
  const scrim = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.get()) * height + dragY.get() }] }));

  const pick = async (aspect: [number, number], set: (uri: string) => void) => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect, quality: 0.8 });
    if (!res.canceled) set(res.assets[0].uri); // TODO: upload to Supabase Storage
  };

  // Sólo se ordena lo que está lleno ahora mismo en el formulario (lo mismo que acepta el backend)
  const llenas = activas({
    areas: areas.length, tipos: jobTypes.length, modalidades: modes.length, ciudades: cities.split(/[,;]/).filter((c) => c.trim()).length,
    sueldo: Number(salary) > 0, disponibilidad: !!hours || !!p.availableFrom,
  });
  const order = ordenDe(prio, llenas);

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const canSave = name.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    const profile: Profile = {
      ...p,
      name: name.trim(),
      initials: initialsOf(name),
      university: uni.trim(),
      major: major.trim(),
      semester: sem,
      bio: bio.trim(),
      bioLong: about.trim(),
      intereses: areas,
      preferences: {
        tipoPuesto: JOB_TYPES.filter((t) => jobTypes.includes(t)).join(" · "),
        modalidad: MODES.filter((m) => modes.includes(m)).join(" · "),
        ciudad: cities.trim(),
        disponible: hours,
      },
      prioridades: prioMoved ? order : p.prioridades,
      salary,
      ignoreHiddenPay: Number(salary) > 0 && ignorePay,
      experience,
      documents: docs,
      skills: { tecnicas: tech, blandas: soft },
    };
    close(() => onSave({ profile, photo, cover }));
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={() => close()} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#061a08" }, scrim]} />
        <Animated.View style={[styles.sheet, { top: Math.max(44, insets.top) }, sheet]} accessibilityViewIsModal role="dialog" aria-modal accessibilityLabel="Editar perfil">
          <GestureDetector gesture={handle}>
            <View style={styles.handle} accessible accessibilityRole="button" accessibilityLabel="Cerrar sin guardar">
              <View style={styles.handlePill} />
            </View>
          </GestureDetector>
          <Text style={styles.title} accessibilityRole="header">Editar perfil</Text>

          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130 + insets.bottom, gap: 30 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* ── Fotos ── */}
              <View>
                <SectionLabel>Fotos</SectionLabel>
                <View style={{ height: 176 }}>
                  <View style={styles.banner}>
                    {cover ? (
                      <Image source={{ uri: cover }} contentFit="cover" style={StyleSheet.absoluteFill} />
                    ) : (
                      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
                        <Defs>
                          <LinearGradient id="banner" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor="#2c5e31" stopOpacity={0.9} />
                            <Stop offset="1" stopColor={colors.fieldBg} stopOpacity={1} />
                          </LinearGradient>
                        </Defs>
                        <Rect width="100%" height="100%" fill="url(#banner)" />
                      </Svg>
                    )}
                    <Pressable onPress={() => pick([16, 9], setCover)} accessibilityRole="button" style={({ pressed }) => [styles.coverBtn, pressed && { backgroundColor: "rgba(13,13,13,0.75)" }]}>
                      <Text style={styles.coverBtnText}>Cambiar portada</Text>
                    </Pressable>
                  </View>
                  <Pressable onPress={() => pick([1, 1], setPhoto)} accessibilityRole="button" accessibilityLabel="Cambiar foto de perfil" style={styles.avatar}>
                    {photo ? <Image source={{ uri: photo }} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Text style={styles.initials}>{initialsOf(name) || "?"}</Text>}
                  </Pressable>
                  <Pressable onPress={() => pick([1, 1], setPhoto)} accessibilityRole="button" hitSlop={8} style={styles.photoLink}>
                    {({ pressed }) => <Text style={[styles.link, pressed && { textDecorationLine: "underline" }]}>Cambiar foto</Text>}
                  </Pressable>
                </View>
              </View>

              {/* ── Sobre ti ── */}
              <View style={{ gap: 14 }}>
                <SectionLabel>Sobre ti</SectionLabel>
                <Labeled label="Nombre completo">
                  <Input value={name} onChangeText={setName} autoComplete="name" textContentType="name" invalid={!name.trim()} />
                </Labeled>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Labeled label="Universidad" style={{ flex: 1 }}><Input value={uni} onChangeText={setUni} /></Labeled>
                  <Labeled label="Carrera" style={{ flex: 1 }}><Input value={major} onChangeText={setMajor} /></Labeled>
                </View>
                <Labeled label="Semestre">
                  <SelectField value={sem} placeholder="Elige tu semestre" accessibilityLabel="Semestre" style={{ height: 44, borderRadius: 10, paddingHorizontal: 14 }} onPress={() => setPicker({ title: "Semestre", options: SEMESTERS, value: sem, onSelect: setSem })} />
                </Labeled>
                <Labeled label="Bio" count={`${bio.length} / ${BIO_MAX}`}>
                  <Input value={bio} onChangeText={setBio} maxLength={BIO_MAX} multiline height={84} />
                </Labeled>
                <Labeled label="Sobre mí" count={`${about.length} / ${ABOUT_MAX}`}>
                  <Input value={about} onChangeText={setAbout} maxLength={ABOUT_MAX} multiline height={160} placeholder="Cuéntales a las empresas quién eres, qué te mueve y qué buscas." />
                </Labeled>
              </View>

              {/* ── Intereses ── */}
              <View>
                <SectionLabel>Intereses</SectionLabel>
                <Text style={styles.fieldLabel}>Áreas (hasta {MAX_AREAS})</Text>
                <View style={styles.areas}>
                  {shownAreas.map((a) => {
                    const on = areas.includes(a);
                    const disabled = !on && areas.length >= MAX_AREAS;
                    return <CheckRow key={a} label={a} checked={on} disabled={disabled} onPress={() => setAreas(toggle(areas, a))} style={{ width: "50%" }} />;
                  })}
                </View>
                <Text style={[styles.fieldLabel, { marginTop: 18 }]}>Modalidad</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18 }}>
                  {MODES.map((m) => <CheckRow key={m} label={m} checked={modes.includes(m)} onPress={() => setModes(toggle(modes, m))} />)}
                </View>
                <Text style={[styles.fieldLabel, { marginTop: 18 }]}>Tipo de puesto</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18 }}>
                  {JOB_TYPES.map((t) => <CheckRow key={t} label={t} checked={jobTypes.includes(t)} onPress={() => setJobTypes(toggle(jobTypes, t))} />)}
                </View>
                <Labeled label="Ciudades" style={{ marginTop: 18 }}>
                  <CityPicker height={44} value={cities.split(/[,;]/).map((c) => c.trim()).filter(Boolean)} onChange={(v) => setCities(v.join(", "))} />
                </Labeled>
                <Labeled label="Disponible" style={{ marginTop: 14 }}>
                  <SelectField
                    value={hours}
                    placeholder="Horas por semana"
                    accessibilityLabel="Horas disponibles por semana"
                    style={{ height: 44, borderRadius: 10, paddingHorizontal: 14 }}
                    onPress={() => setPicker({ title: "Horas por semana", options: HOURS, value: hours, onSelect: setHours })}
                  />
                </Labeled>
              </View>

              {/* ── Qué te importa más (orden de las preferencias para el match) ── */}
              <View>
                <SectionLabel>¿Qué te importa más?</SectionLabel>
                <Text style={[styles.fieldLabel, { marginBottom: 12 }]}>
                  Arrastra para ordenar. Lo de arriba pesa más en tu compatibilidad. Sólo aparece lo que llenaste en tu perfil.
                </Text>
                <Labeled label="Sueldo mínimo (MXN al mes)" style={{ marginBottom: 14 }}>
                  <Input value={salary} onChangeText={(v) => setSalary(v.replace(/\D/g, "").slice(0, 7))} keyboardType="number-pad" placeholder="Opcional" accessibilityLabel="Sueldo mínimo que buscas, en pesos al mes" />
                </Labeled>
                {order.length > 0 ? (
                  <PriorityList
                    order={order}
                    onChange={(next) => {
                      setPrio(next);
                      setPrioMoved(true);
                    }}
                  />
                ) : (
                  <Text style={styles.fieldLabel}>Llena tus preferencias de arriba para poder ordenarlas.</Text>
                )}
                {order.includes("sueldo") && <HiddenPaySwitch value={ignorePay} onChange={setIgnorePay} />}
              </View>

              {/* ── Experiencia ── */}
              <View>
                <SectionLabel>Experiencia</SectionLabel>
                <ExperienceEditor items={experience} onChange={setExperience} openPicker={setPicker} />
              </View>

              {/* ── Habilidades ── */}
              <View>
                <SectionLabel>Habilidades</SectionLabel>
                <SkillGroup title="Técnicas" skills={tech} onChange={setTech} openPicker={setPicker} />
                <View style={{ height: 22 }} />
                <SkillGroup title="Blandas" skills={soft} onChange={setSoft} openPicker={setPicker} />
              </View>

              {/* ── Documentos ── */}
              <View>
                <SectionLabel>Documentos</SectionLabel>
                <DocsEditor docs={docs} onChange={setDocs} />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>

          <View style={[styles.bar, { paddingBottom: Math.max(30, insets.bottom + 8) }]}>
            <Pressable onPress={() => close()} accessibilityRole="button" style={{ height: 52, paddingHorizontal: 14, justifyContent: "center" }}>
              {({ pressed }) => <Text style={[styles.cancel, pressed && { color: colors.lime }]}>Cancelar</Text>}
            </Pressable>
            <Pressable
              onPress={save}
              disabled={!canSave}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSave }}
              style={({ pressed }) => [styles.save, { backgroundColor: !canSave ? colors.disabledBg : pressed ? colors.limeHover : colors.lime }]}
            >
              <Text style={[styles.saveText, !canSave && { color: colors.disabledText }]}>Guardar cambios</Text>
            </Pressable>
          </View>
        </Animated.View>

        <OptionSheet
          visible={!!picker}
          title={picker?.title ?? ""}
          options={picker?.options ?? []}
          value={picker?.value}
          onSelect={(v) => picker?.onSelect(v)}
          onClose={() => setPicker(null)}
        />
      </GestureHandlerRootView>
    </Modal>
  );
}

/* ── Pieces ─────────────────────────────────────────────────────── */

function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.sectionLabel} accessibilityRole="header">{children}</Text>;
}

function Labeled({ label, count, style, children }: { label: string; count?: string; style?: object; children: ReactNode }) {
  return (
    <View style={style}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
      {count && <Text style={styles.count}>{count}</Text>}
    </View>
  );
}

function Input({ height = 44, multiline, style, ...rest }: React.ComponentProps<typeof Field>) {
  return (
    <Field
      height={height}
      multiline={multiline}
      textAlignVertical={multiline ? "top" : "center"}
      style={[{ borderRadius: 10, fontSize: 15, fontFamily: fonts.regular, paddingHorizontal: 14 }, multiline && { paddingTop: 12, paddingBottom: 12, lineHeight: 21 }, style]}
      {...rest}
    />
  );
}

function CheckRow({ label, checked, disabled, onPress, style }: { label: string; checked: boolean; disabled?: boolean; onPress: () => void; style?: object }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      style={[{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 38, opacity: disabled ? 0.4 : 1 }, style]}
    >
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked && (
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12l5 5 9-10" />
          </Svg>
        )}
      </View>
      <Text style={styles.checkLabel}>{label}</Text>
    </Pressable>
  );
}

/* ── Experiencia ── */

const YEARS = (() => {
  const now = new Date().getFullYear();
  return Array.from({ length: 16 }, (_, i) => String(now + 1 - i));
})();

/** Month + year, each from a list */
function MonthYear({ label, value, disabled, onChange, openPicker }: { label: string; value: { m: string; y: string }; disabled?: boolean; onChange: (v: { m: string; y: string }) => void; openPicker: (p: Picker) => void }) {
  const field = { height: 44, borderRadius: 10, paddingHorizontal: 14 };
  return (
    <View style={{ opacity: disabled ? 0.4 : 1 }} pointerEvents={disabled ? "none" : "auto"}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1.3 }}>
          <SelectField value={value.m} placeholder="Mes" accessibilityLabel={`${label}: mes`} style={field} onPress={() => openPicker({ title: `${label}: mes`, options: MONTH_NAMES, value: value.m, onSelect: (m) => onChange({ ...value, m }) })} />
        </View>
        <View style={{ flex: 1 }}>
          <SelectField value={value.y} placeholder="Año" accessibilityLabel={`${label}: año`} style={field} onPress={() => openPicker({ title: `${label}: año`, options: YEARS, value: value.y, onSelect: (y) => onChange({ ...value, y }) })} />
        </View>
      </View>
    </View>
  );
}

/** { m: "Agosto", y: "2024" } ⇄ "2024-08" */
const toYm = (v: { m: string; y: string }) => (v.m && v.y ? `${v.y}-${String(MONTH_NAMES.indexOf(v.m) + 1).padStart(2, "0")}` : "");
const fromYm = (ym?: string) => (ym ? { y: ym.slice(0, 4), m: MONTH_NAMES[Number(ym.slice(5, 7)) - 1] ?? "" } : { m: "", y: "" });
const EMPTY_DATE = { m: "", y: "" };

/** The list of experiences: tap one to edit it, "Quitar" to remove it, "+ Agregar experiencia" for a new one */
function ExperienceEditor({ items, onChange, openPicker }: { items: Experience[]; onChange: (e: Experience[]) => void; openPicker: (p: Picker) => void }) {
  const [editing, setEditing] = useState<string | null>(null); // an entry's id, "new", or null
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [start, setStart] = useState(EMPTY_DATE);
  const [end, setEnd] = useState(EMPTY_DATE);
  const [desc, setDesc] = useState("");
  const [current, setCurrent] = useState(false);
  const [tried, setTried] = useState(false);

  const editingItem = items.find((x) => x.id === editing);
  // Activities from registration may have no dates; experiences need when they started
  const datesOptional = editingItem?.kind === "actividad";
  const startYm = toYm(start);
  const endYm = toYm(end);
  const dateError =
    (start.m || start.y) && !startYm
      ? "Completa el mes y el año de inicio."
      : !datesOptional && !startYm
        ? "Elige el mes y el año en que empezaste."
        : !current && (end.m || end.y) && !endYm
          ? "Completa el mes y el año de fin."
          : !current && startYm && !endYm && !datesOptional
            ? "Elige cuándo terminaste, o marca «Es mi experiencia actual»."
            : !current && startYm && endYm && endYm < startYm
              ? "La fecha de fin no puede ser antes de la de inicio."
              : null;
  const ready = (!!company.trim() || datesOptional) && !!role.trim() && !dateError;

  const open = (e: Experience | null) => {
    setEditing(e ? e.id : "new");
    setCompany(e?.company ?? "");
    setRole(e?.role ?? "");
    setStart(fromYm(e?.start));
    setEnd(fromYm(e?.end));
    setDesc(e?.desc ?? "");
    setCurrent(e?.current ?? false);
    setTried(false);
  };
  const reset = () => setEditing(null);
  const commit = () => {
    setTried(true);
    if (!ready) return;
    const s = startYm || undefined;
    const e = current ? undefined : endYm || undefined;
    const entry: Experience = {
      ...(editingItem ?? { id: `e${Date.now()}` }),
      company: company.trim(),
      role: role.trim(),
      desc: desc.trim(),
      start: s,
      end: e,
      current: current && !!s,
      period: periodOf(s, e, current),
    };
    // Newest first, like the timeline on Perfil (current ones on top)
    const key = (x: Experience) => (x.current ? "9999" : (x.end ?? x.start ?? ""));
    onChange([...items.filter((x) => x.id !== entry.id), entry].sort((a, b) => key(b).localeCompare(key(a))));
    reset();
  };

  const form = (
    <View style={[styles.entry, { flexDirection: "column", alignItems: "stretch", gap: 10 }]}>
      <Labeled label="Empresa u organización"><Input value={company} onChangeText={setCompany} placeholder="Ej. Nopal Analytics" /></Labeled>
      <Labeled label="Puesto"><Input value={role} onChangeText={setRole} placeholder="Ej. Analista de datos" /></Labeled>
      <MonthYear label="Inicio" value={start} onChange={setStart} openPicker={openPicker} />
      <MonthYear label="Fin" value={end} disabled={current} onChange={setEnd} openPicker={openPicker} />
      <CheckRow label="Es mi experiencia actual" checked={current} onPress={() => setCurrent(!current)} />
      {tried && dateError ? <Text style={styles.formError} accessibilityLiveRegion="polite">{dateError}</Text> : null}
      <Labeled label="¿Qué hiciste?"><Input value={desc} onChangeText={setDesc} multiline height={84} maxLength={200} placeholder="Una o dos líneas" /></Labeled>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Pressable onPress={reset} accessibilityRole="button" style={{ height: 40, paddingHorizontal: 8, justifyContent: "center" }}>
          <Text style={styles.cancelSmall}>Cancelar</Text>
        </Pressable>
        <Pressable
          onPress={commit}
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready }}
          style={({ pressed }) => [styles.smallCta, { backgroundColor: !ready ? colors.disabledBg : pressed ? colors.limeHover : colors.lime }]}
        >
          <Text style={[styles.smallCtaText, !ready && { color: colors.disabledText }]}>{editingItem ? "Guardar experiencia" : "Agregar experiencia"}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={{ gap: 10 }}>
      {items.length === 0 && !editing && <Text style={styles.emptyNote}>Agrega prácticas, trabajos, proyectos o voluntariados.</Text>}
      {items.map((e) =>
        e.id === editing ? (
          <View key={e.id}>{form}</View>
        ) : (
          <View key={e.id} style={styles.entry}>
            <Pressable
              onPress={() => open(e)}
              disabled={!!editing}
              accessibilityRole="button"
              accessibilityLabel={`Editar ${e.company || e.role}`}
              style={({ pressed }) => [{ flex: 1, minWidth: 0 }, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.entryTitle} numberOfLines={1}>{e.company || e.role}</Text>
              <Text style={styles.entrySub} numberOfLines={2}>{[e.company ? e.role : "", rangeLabel(e.start, e.end, e.current) || e.period].filter(Boolean).join(" · ")}</Text>
              <Text style={styles.editLink}>Editar</Text>
            </Pressable>
            <Pressable onPress={() => onChange(items.filter((x) => x.id !== e.id))} accessibilityRole="button" accessibilityLabel={`Quitar ${e.company || e.role}`} hitSlop={8}>
              {({ pressed }) => <Text style={[styles.remove, pressed && { opacity: 0.6 }]}>Quitar</Text>}
            </Pressable>
          </View>
        ),
      )}
      {editing === "new" ? form : !editing && <AddRow label="Agregar experiencia" onPress={() => open(null)} />}
    </View>
  );
}

function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.addRow, pressed && { borderColor: colors.lime }]}>
      <Text style={styles.addRowText}>+ {label}</Text>
    </Pressable>
  );
}

type Skill = { name: string; level: SkillLevel };
type Picker = { title: string; options: string[]; value: string; onSelect: (v: string) => void };

function SkillGroup({ title, skills, onChange, openPicker }: { title: string; skills: Skill[]; onChange: (s: Skill[]) => void; openPicker: (p: Picker) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const name = draft.trim();
    if (!name) return;
    if (!skills.some((s) => s.name.toLowerCase() === name.toLowerCase())) onChange([...skills, { name, level: 1 }]);
    setDraft("");
  };
  return (
    <View>
      <Text style={styles.group}>{title}</Text>
      {skills.map((s, i) => (
        <View key={s.name} style={[styles.skillRow, i > 0 && { borderTopWidth: 1, borderColor: colors.hairline }]}>
          <Text style={styles.skillName} numberOfLines={1}>{s.name}</Text>
          <Pressable
            onPress={() =>
              openPicker({
                title: s.name,
                options: [...LEVELS],
                value: LEVELS[s.level - 1],
                onSelect: (v) => onChange(skills.map((x) => (x.name === s.name ? { ...x, level: (LEVELS.indexOf(v as (typeof LEVELS)[number]) + 1) as SkillLevel } : x))),
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Nivel de ${s.name}: ${LEVELS[s.level - 1]}`}
            style={({ pressed }) => [styles.level, pressed && { borderColor: colors.lime }]}
          >
            <Text style={styles.levelText}>{LEVELS[s.level - 1]}</Text>
          </Pressable>
          <Pressable onPress={() => onChange(skills.filter((x) => x.name !== s.name))} accessibilityRole="button" accessibilityLabel={`Quitar ${s.name}`} hitSlop={8}>
            {({ pressed }) => <Text style={[styles.remove, pressed && { opacity: 0.6 }]}>Quitar</Text>}
          </Pressable>
        </View>
      ))}
      <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ flex: 1 }}>
          <Input value={draft} onChangeText={setDraft} placeholder="Agregar habilidad" height={40} returnKeyType="done" submitBehavior="submit" onSubmitEditing={add} accessibilityLabel={`Agregar habilidad ${title.toLowerCase()}`} />
        </View>
        <Pressable onPress={add} accessibilityRole="button" hitSlop={8} disabled={!draft.trim()} style={{ opacity: draft.trim() ? 1 : 0.5 }}>
          <Text style={styles.addText}>Agregar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.forest, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  handle: { height: 28, alignItems: "center", justifyContent: "center" },
  handlePill: { width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(245,245,240,0.35)" },
  title: { paddingTop: 2, paddingHorizontal: 20, paddingBottom: 14, fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: -0.98, color: colors.offWhite },

  sectionLabel: { marginBottom: 12, fontFamily: fonts.light, fontSize: 12, letterSpacing: 2.2, textTransform: "uppercase", color: "rgba(245,245,240,0.6)" },
  fieldLabel: { marginBottom: 6, fontFamily: fonts.light, fontSize: 13, color: "rgba(245,245,240,0.7)" },
  count: { marginTop: 6, alignSelf: "flex-end", fontFamily: fonts.light, fontSize: 12, color: "rgba(245,245,240,0.6)" },

  banner: { height: 132, borderRadius: 14, overflow: "hidden" },
  coverBtn: { position: "absolute", top: 10, right: 10, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: "rgba(13,13,13,0.55)", justifyContent: "center" },
  coverBtnText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.offWhite },
  avatar: { position: "absolute", left: 16, top: 92, width: 80, height: 80, borderRadius: 40, borderWidth: 3, borderColor: colors.lime, overflow: "hidden", backgroundColor: colors.fieldBg, alignItems: "center", justifyContent: "center" },
  initials: { fontFamily: fonts.black, fontSize: 26, letterSpacing: -0.8, color: colors.offWhite },
  photoLink: { position: "absolute", left: 108, top: 140 },
  link: { fontFamily: fonts.semibold, fontSize: 13, color: colors.lime },

  areas: { flexDirection: "row", flexWrap: "wrap", rowGap: 4 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.fieldBorder, backgroundColor: colors.fieldBg, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.lime, borderColor: colors.lime },
  checkLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.offWhite },

  group: { marginBottom: 4, fontFamily: fonts.semibold, fontSize: 13, color: colors.lime },
  skillRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  skillName: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.offWhite },
  level: { width: 96, height: 32, borderRadius: 8, borderWidth: 1.5, borderColor: colors.fieldBorder, backgroundColor: colors.fieldBg, paddingHorizontal: 10, justifyContent: "center" },
  levelText: { fontFamily: fonts.regular, fontSize: 13, color: colors.offWhite },
  remove: { fontFamily: fonts.semibold, fontSize: 13, color: "#ff9b85" },
  addText: { fontFamily: fonts.bold, fontSize: 14, color: colors.lime },
  emptyNote: { fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  entry: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.card, flexDirection: "row", alignItems: "center", gap: 12 },
  entryTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.offWhite },
  entrySub: { marginTop: 2, fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
  editLink: { marginTop: 6, fontFamily: fonts.semibold, fontSize: 13, color: colors.lime },
  formError: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: "#ff9b85" },
  addRow: { height: 44, borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.fieldBorder, alignItems: "center", justifyContent: "center" },
  addRowText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.lime },
  cancelSmall: { fontFamily: fonts.semibold, fontSize: 14, color: colors.offWhite },
  smallCta: { flex: 1, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  smallCtaText: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },

  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 20, backgroundColor: colors.forest, borderTopWidth: 1, borderColor: "rgba(245,245,240,0.10)", flexDirection: "row", alignItems: "center", gap: 8 },
  cancel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.offWhite },
  save: { flex: 1, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  saveText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
});
