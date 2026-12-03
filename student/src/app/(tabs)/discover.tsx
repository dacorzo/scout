import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
import { JOBS, NO_FILTERS, filterCount, filterJobs, type Filters, type Job } from "@/lib/jobs";
import { EASE_OUT, tabIn } from "@/lib/motion";
import { fetchFeed } from "@/lib/live";
import { isPriority, savedIds, store, useStudent } from "@/lib/student-store";

type ViewMode = "stack" | "grid";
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

  // The deck skips vacancies already saved, applied to or declined. Taken as a snapshot (when the
  // screen opens or the deck restarts) so saving a card doesn't pull it out from under the index.
  const [skip, setSkip] = useState(() => new Set([...savedIds(student), ...student.declined, ...student.closed]));
  // Live accounts: the backend's feed (already personal: no saved, applied or declined ones)
  const isLive = student.account === "live";
  const source = isLive ? (student.feed ?? []) : JOBS;
  const load = () => {
    if (!isLive) return;
    fetchFeed()
      .then((feed) => {
        store.setFeed(feed);
        setIndex(0);
        setHistory([]);
        setUndoUntil(0);
      })
      .catch(() => null);
  };
  const needsFeed = isLive && student.feed === null;
  useEffect(() => {
    if (!needsFeed) return;
    fetchFeed()
      .then(store.setFeed)
      .catch(() => null);
  }, [needsFeed]);
  const jobs = filterJobs(source, filters).filter((j) => !skip.has(j.id) && !student.declined.includes(j.id));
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
    if (exiting === "right") store.save(job.id); // "sent" was already recorded by "Me interesa"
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
    if (isLive) load();
    setSkip(new Set([...savedIds(student), ...student.declined, ...student.closed]));
    setIndex(0);
    setHistory([]);
    setUndoUntil(0);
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
            <JobGrid jobs={jobs} onOpen={openJob} />
          ) : (
            <Deck
              jobs={jobs}
              index={index}
              exiting={exiting}
              onSwipe={swipe}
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
});
