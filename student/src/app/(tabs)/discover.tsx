import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { showAlert } from "@/lib/alert";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Deck, UNDO_MS, type SwipeDir } from "@/components/discover/Deck";
import { FiltersSheet } from "@/components/discover/FiltersSheet";
import { JobGrid } from "@/components/discover/JobGrid";
import { GridIcon, Sliders, StackIcon } from "@/components/icons";
import { InterestModal } from "@/components/InterestModal";
import { JobDetailSheet } from "@/components/JobDetailSheet";
import { ScoutMark } from "@/components/ScoutMark";
import { colors, fonts } from "@/constants/theme";
import { JOBS, NO_FILTERS, filterCount, filterJobs, findJob, type Filters, type Job } from "@/lib/jobs";
import { EASE_OUT, tabIn } from "@/lib/motion";
import { refreshAll } from "@/lib/auth";
import { exito } from "@/lib/haptics";
import { fetchFeed } from "@/lib/live";
import { SUPER_LIKES_PER_WEEK, isPriority, store, superLikesLeft, useStudent, type StudentState } from "@/lib/student-store";

type ViewMode = "stack" | "grid";
const NO_JOBS: Job[] = []; // live feed still loading
const TABS = ["Para ti", "Guardadas", "Aplicadas", "Descartadas"] as const;
type Tab = (typeof TABS)[number];
const EMPTY: Record<Tab, { title: string; body: string }> = {
  "Para ti": { title: "Viste todas las vacantes", body: "Ajusta tus filtros para ver más." },
  Guardadas: { title: "Nada guardado", body: "Desliza una vacante a la derecha para guardarla." },
  Aplicadas: { title: "Aún no aplicas", body: "Toca la estrella o «Me interesa» en una vacante." },
  Descartadas: { title: "Nada descartado", body: "Las vacantes que descartes con la X quedan aquí." },
};

/** Already acted on: saved, applied to, declined, closed or discarded (none of these go in the deck or «Para ti») */
const handled = (s: StudentState, id: string) => !!s.saved[id] || !!s.apps[id] || s.declined.includes(id) || s.closed.includes(id) || s.discarded.includes(id);
type Action = "discard" | "save" | "sent";
const ACTION: Record<SwipeDir, Action> = { left: "discard", right: "save", up: "sent" };

/** Descubrir — Student: swipe deck (default) or 2-column grid over the same filtered list. */
export default function Discover() {
  const insets = useSafeAreaInsets();

  const [view, setView] = useState<ViewMode>("stack");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [index, setIndex] = useState(0);
  const [history, setHistory] = useState<{ id: string; action: Action }[]>([]);
  const [acted, setActed] = useState(false);
  const [undoUntil, setUndoUntil] = useState(0);
  const [exiting, setExiting] = useState<SwipeDir | null>(null);
  const [sheetJob, setSheetJob] = useState<Job | null>(null); // vacancy detail
  const [starJob, setStarJob] = useState<Job | null>(null); // ★ on the deck → "Me interesa" with Super like
  const student = useStudent();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filtersKey, setFiltersKey] = useState(0);

  // Shortcuts ("Ver vacantes similares", the "Para ti" notification) arrive with ?career=…:
  // apply it as the Carrera filter once, restart the deck, then drop the param.
  const { career } = useLocalSearchParams<{ career?: string }>();
  const [appliedCareer, setAppliedCareer] = useState<string | undefined>(undefined);
  if (career && career !== appliedCareer) {
    setAppliedCareer(career);
    setFilters({ ...NO_FILTERS, career: career.split(",") });
    setIndex(0);
    setHistory([]);
    setUndoUntil(0);
  }
  if (!career && appliedCareer) setAppliedCareer(undefined);
  useEffect(() => {
    if (career) router.setParams({ career: undefined });
  }, [career]);

  // Live accounts: the backend's feed (no applied or discarded ones; saved ones are left out here)
  const isLive = student.account === "live";
  // NO_JOBS, not a new [] each render: the deck rebuilds whenever `source` changes
  const source = isLive ? (student.feed ?? NO_JOBS) : JOBS;
  const needsFeed = isLive && student.feed === null;
  useEffect(() => {
    if (!needsFeed) return;
    fetchFeed()
      .then(store.setFeed)
      .catch(() => null);
  }, [needsFeed]);

  // The deck's order, taken when the screen opens, the feed arrives, filters change or it restarts,
  // without what the student already acted on. A snapshot, so saving a card doesn't pull it out
  // from under the index.
  const build = () => filterJobs(source, filters).filter((j) => !handled(student, j.id)).map((j) => j.id);
  const [order, setOrder] = useState<string[]>(build);
  const [epoch, setEpoch] = useState(0);
  const [builtFrom, setBuiltFrom] = useState({ source, filters, epoch });
  if (builtFrom.source !== source || builtFrom.filters !== filters || builtFrom.epoch !== epoch) {
    setBuiltFrom({ source, filters, epoch });
    setOrder(build());
    setIndex(0);
    setHistory([]);
    setUndoUntil(0);
  }

  // Taken out of Guardadas (here or in Guardadas): back on the stack, as the next card
  const [savedBefore, setSavedBefore] = useState(student.saved);
  if (savedBefore !== student.saved) {
    setSavedBefore(student.saved);
    const gone = Object.keys(savedBefore).filter((id) => !student.saved[id] && !handled(student, id));
    const ahead = new Set(order.slice(index));
    const back = gone.filter((id) => !ahead.has(id));
    if (back.length) setOrder([...order.slice(0, index), ...back, ...order.slice(index)]);
  }

  const byId = new Map(source.map((j) => [j.id, j]));
  const jobOf = (id: string) => byId.get(id) ?? findJob(id);
  const jobs = order.map(jobOf).filter((j): j is Job => !!j && !student.declined.includes(j.id));

  // Grid: the same vacancies split in tabs. «Para ti» leaves out everything already acted on.
  const [tab, setTab] = useState<Tab>("Para ti");
  const byNewest = (ids: string[], at: (id: string) => number) => [...ids].sort((a, b) => at(b) - at(a));
  const lists: Record<Tab, Job[]> = {
    "Para ti": filterJobs(source, filters).filter((j) => !handled(student, j.id)),
    Guardadas: filterJobs(
      byNewest(Object.keys(student.saved).filter((id) => !student.apps[id]), (id) => student.saved[id].at).map(jobOf).filter((j): j is Job => !!j),
      filters,
    ),
    Aplicadas: filterJobs(
      byNewest(Object.keys(student.apps).filter((id) => !student.declined.includes(id)), (id) => student.apps[id].at).map(jobOf).filter((j): j is Job => !!j),
      filters,
    ),
    Descartadas: filterJobs(
      student.discarded.filter((id) => !student.saved[id] && !student.apps[id]).map(jobOf).filter((j): j is Job => !!j),
      filters,
    ),
  };
  const badge = filterCount(filters);
  const last = history[history.length - 1];

  // ── Deck actions ──
  const swipe = (dir: SwipeDir) => {
    if (exiting || index >= jobs.length) return;
    setExiting(dir);
  };
  const exited = () => {
    if (!exiting) return;
    const job = jobs[index];
    setHistory((h) => [...h, { id: job.id, action: ACTION[exiting] }]);
    if (exiting === "right") store.save(job.id);
    // Swiped up: a Super like, sent now (from ★ / "Me interesa" it was already sent with its text)
    if (exiting === "up" && !store.get().apps[job.id]) {
      store.apply(job.id, "", true);
      exito();
    }
    if (exiting === "left") store.discard(job.id);
    setIndex((i) => i + 1);
    setExiting(null);
    setActed(true);
    setUndoUntil(Date.now() + UNDO_MS);
  };
  const undo = () => {
    if (!last || last.action === "sent") return;
    if (last.action === "save") store.remove(last.id);
    if (last.action === "discard") store.undoDiscard(last.id);
    setHistory((h) => h.slice(0, -1));
    setIndex((i) => Math.max(0, i - 1));
    setUndoUntil(0);
  };
  const restart = () => {
    // Live: a fresh feed (the deck rebuilds when it arrives); either way, start over now
    if (isLive)
      fetchFeed()
        .then(store.setFeed)
        .catch(() => null);
    setEpoch((e) => e + 1);
  };

  // ── View switch: content fades down out (150ms), swaps, fades back in (300ms) ──
  const fade = useSharedValue(1);
  const contentStyle = useAnimatedStyle(() => ({ opacity: fade.get(), transform: [{ translateY: (1 - fade.get()) * 8 }] }));
  const toggleView = () => {
    fade.set(withTiming(0, { duration: 150, easing: Easing.in(Easing.quad) }));
    setTimeout(() => {
      setView((v) => (v === "stack" ? "grid" : "stack"));
      fade.set(withTiming(1, { duration: 300, easing: EASE_OUT }));
    }, 150);
  };

  const applyFilters = (f: Filters) => {
    setFilters(f);
    restart();
    setFiltersOpen(false);
  };

  const grid = view === "grid";

  // A vacancy got "Me interesa" (or was declined): if it's the card on top of the deck, it leaves.
  const leaveDeck = (job: Job, dir: SwipeDir) => {
    if (!grid && jobs[index]?.id === job.id && !exiting) setExiting(dir);
  };
  const openJob = (job: Job) => {
    store.viewed(job.id);
    setSheetJob(job);
  };
  const closeAll = () => {
    setSheetJob(null);
    setStarJob(null);
  };
  const detail = sheetJob ? { saved: student.saved[sheetJob.id], app: student.apps[sheetJob.id] } : null;

  return (
    <View style={styles.screen}>
      <Animated.View entering={tabIn(500)}>
        <View style={[styles.brand, { paddingTop: Math.max(54, insets.top + 8) }]} accessible accessibilityLabel="Scout">
          <ScoutMark width={26} height={23} />
          <Text style={styles.wordmark}>scout</Text>
        </View>
        <View style={styles.header}>
          <Text style={styles.h1} accessibilityRole="header">Descubrir</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={toggleView}
              accessibilityRole="button"
              accessibilityLabel={grid ? "Ver en tarjetas" : "Ver en cuadrícula"}
              style={({ pressed }) => [
                styles.toggle,
                grid && { backgroundColor: "rgba(171,235,104,0.12)", borderColor: colors.lime },
                pressed && !grid && { backgroundColor: "rgba(245,245,240,0.06)" },
              ]}
            >
              {grid ? <StackIcon size={18} color={colors.lime} /> : <GridIcon size={18} color={colors.offWhite} />}
            </Pressable>
            <Pressable
              onPress={() => {
                setFiltersKey((k) => k + 1);
                setFiltersOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={badge ? `Filtros, ${badge} activos` : "Filtros"}
              style={({ pressed }) => [styles.filters, pressed && { backgroundColor: "rgba(245,245,240,0.06)" }]}
            >
              <Sliders size={18} color={colors.offWhite} strokeWidth={2} />
              <Text style={styles.filtersText}>Filtros</Text>
              {badge > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{badge}</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </Animated.View>

      <Animated.View entering={tabIn(550, 80)} style={{ flex: 1 }}>
        <Animated.View style={[{ flex: 1, paddingTop: 0 }, contentStyle]}>
          {grid ? (
            <>
              <View style={styles.tabs} accessibilityRole="tablist">
                {TABS.map((t) => {
                  const on = t === tab;
                  const n = lists[t].length;
                  return (
                    <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${t}, ${n}`} style={styles.tab}>
                      <Text style={[styles.tabText, on && { color: colors.offWhite }]} numberOfLines={1}>
                        {t}
                        {t !== "Para ti" && n > 0 ? <Text style={styles.tabCount}> {n}</Text> : null}
                      </Text>
                      {on && <View style={styles.underline} />}
                    </Pressable>
                  );
                })}
              </View>
              <JobGrid key={tab} jobs={lists[tab]} onOpen={openJob} onRefresh={() => refreshAll()} empty={EMPTY[tab]} featureBest={tab === "Para ti"} />
            </>
          ) : (
            <Deck
              jobs={jobs}
              index={index}
              exiting={exiting}
              onSwipe={swipe}
              canSuperLike={superLikesLeft(student) > 0}
              onNoSuperLikes={() => showAlert("Sin Super likes esta semana", `Ya usaste tus ${SUPER_LIKES_PER_WEEK} Super likes de esta semana. Puedes guardar la vacante o mostrar interés sin prioridad.`)}
              onSuperLike={() => jobs[index] && setStarJob(jobs[index])}
              onExited={exited}
              onOpen={openJob}
              onRestart={restart}
              acted={acted}
              undoUntil={undoUntil}
              canUndo={!!last && last.action !== "sent"}
              onUndo={undo}
            />
          )}
        </Animated.View>
      </Animated.View>

      <FiltersSheet key={filtersKey} open={filtersOpen} onClose={() => setFiltersOpen(false)} jobs={source} applied={filters} onApply={applyFilters} />
      <JobDetailSheet
        job={sheetJob}
        saved={!!detail?.saved}
        priority={!!sheetJob && isPriority(student, sheetJob.id)}
        stage={detail?.app?.stage ?? 0}
        onClose={() => setSheetJob(null)}
        onOpenJob={setSheetJob}
        onSave={() => sheetJob && store.save(sheetJob.id)}
        onRemove={() => sheetJob && store.remove(sheetJob.id)}
        onTogglePriority={() => sheetJob && store.togglePriority(sheetJob.id)}
        onApplied={() => sheetJob && leaveDeck(sheetJob, "up")}
        onCompleteApplication={(j) => {
          setSheetJob(null);
          router.push({ pathname: "/apply", params: { id: j.id } });
        }}
        onDecline={(job) => {
          store.decline(job.id);
          setSheetJob(null);
        }}
        onContinue={closeAll}
        onViewApps={() => {
          closeAll();
          router.navigate("/saved");
        }}
      />
      {starJob && (
        <InterestModal
          job={starJob}
          superLike
          onClose={() => setStarJob(null)}
          onSuccess={() => leaveDeck(starJob, "up")}
          onContinue={closeAll}
          onViewApps={() => {
            closeAll();
            router.navigate("/saved");
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  brand: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  wordmark: { fontFamily: fonts.black, fontSize: 22, lineHeight: 28, letterSpacing: -0.66, color: colors.lime },
  header: { paddingTop: 18, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  h1: { fontFamily: fonts.black, fontSize: 36, lineHeight: 42, letterSpacing: -1.44, color: colors.offWhite },
  toggle: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: colors.offWhite, alignItems: "center", justifyContent: "center" },
  filters: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1.5, borderColor: colors.offWhite, flexDirection: "row", alignItems: "center", gap: 8 },
  filtersText: { fontFamily: fonts.bold, fontSize: 15, color: colors.offWhite },
  badge: { position: "absolute", top: -7, right: -5, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.lime, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: fonts.black, fontSize: 12, color: colors.ink },
  tabs: { marginTop: 12, paddingHorizontal: 20, flexDirection: "row", gap: 18, borderBottomWidth: 1, borderColor: "rgba(245,245,240,0.12)" },
  tab: { paddingTop: 6, paddingBottom: 10 },
  tabText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.textMuted },
  tabCount: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  underline: { position: "absolute", left: 0, right: 0, bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.lime },
});
