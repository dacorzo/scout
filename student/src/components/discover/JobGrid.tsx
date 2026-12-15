import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { RefreshScroll } from "@/components/RefreshScroll";
import { colors, fonts } from "@/constants/theme";
import type { Job } from "@/lib/jobs";

import { DeckEmpty } from "./Deck";

const GAP = 8;
const TILE_H = 196;

/** Match tiers (CLAUDE.md): ≥ 85 high, 70–84 medium, < 70 low */
const tierColor = (m: number) => (m >= 70 ? colors.lime : m >= 50 ? colors.amber : colors.placeholder); // alta ≥ 70 · media 50–69 · baja ≤ 49

/**
 * Grid mode: two columns of short, even tiles — company and ↗ on top, the title big at the
 * bottom, a quiet meta line and the match as a line. The best match gets the lime tile.
 * Tapping one opens the same detail sheet as the deck.
 */
export function JobGrid({ jobs, onOpen, onRefresh, empty, featureBest = true }: { jobs: Job[]; onOpen: (job: Job) => void; onRefresh: () => Promise<unknown>; empty?: { title: string; body: string }; featureBest?: boolean }) {
  const rows: Job[][] = [];
  for (let i = 0; i < jobs.length; i += 2) rows.push(jobs.slice(i, i + 2));
  const best = featureBest ? jobs.reduce<Job | null>((b, j) => (!b || j.match > b.match ? j : b), null) : null;

  return (
    <RefreshScroll onRefresh={onRefresh} style={{ flex: 1 }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {jobs.length === 0 ? (
        <View style={{ paddingVertical: 48, minHeight: 320 }}>
          <DeckEmpty title={empty?.title} body={empty?.body} />
        </View>
      ) : (
        rows.map((row) => (
          <View key={row[0].id} style={{ flexDirection: "row", gap: GAP }}>
            {row.map((job) => <Tile key={job.id} job={job} featured={job.id === best?.id} onOpen={onOpen} />)}
            {row.length === 1 && <View style={{ flex: 1 }} />}
          </View>
        ))
      )}
    </RefreshScroll>
  );
}

function Tile({ job, featured, onOpen }: { job: Job; featured: boolean; onOpen: (job: Job) => void }) {
  const ink = featured ? colors.ink : colors.offWhite;
  const soft = featured ? "rgba(13,13,13,0.6)" : colors.textMuted;
  const pay = job.payShort ?? `$${Math.round(job.pay / 1000)}k`;
  const line = featured ? colors.forest : tierColor(job.match);

  return (
    <Pressable
      onPress={() => onOpen(job)}
      accessibilityRole="button"
      accessibilityLabel={`${job.title}, ${job.company}, ${job.mode}, ${pay} al mes, ${job.match}% de match`}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: featured ? (pressed ? colors.limeHover : colors.lime) : pressed ? colors.cardPressed : colors.card },
      ]}
    >
      <View style={styles.top}>
        <Text style={[styles.company, { color: soft }]} numberOfLines={2}>{job.company}</Text>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M7 17L17 7M9 7h8v8" />
        </Svg>
      </View>

      <View style={{ flex: 1 }} />

      <Text style={[styles.title, { color: ink }]} numberOfLines={3}>{job.title}</Text>
      <Text style={[styles.meta, { color: soft }]} numberOfLines={1}>{job.mode} · {pay}/mes</Text>

      <View style={styles.matchRow}>
        <View style={[styles.track, { backgroundColor: featured ? "rgba(13,13,13,0.15)" : colors.track }]}>
          <View style={{ width: `${job.match}%`, height: "100%", borderRadius: 2, backgroundColor: line }} />
        </View>
        <Text style={[styles.matchText, { color: featured ? colors.ink : line }]}>{job.match}%</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 24, gap: GAP },
  tile: { flex: 1, minHeight: TILE_H, borderRadius: 16, padding: 14 },
  top: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  company: { flex: 1, fontFamily: fonts.regular, fontSize: 12, lineHeight: 15 },
  title: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 22, letterSpacing: -0.4 },
  meta: { marginTop: 6, fontFamily: fonts.regular, fontSize: 12 },
  matchRow: { marginTop: 10, flexDirection: "row", alignItems: "center", gap: 8 },
  track: { flex: 1, height: 3, borderRadius: 2, overflow: "hidden" },
  matchText: { fontFamily: fonts.black, fontSize: 12, letterSpacing: -0.2 },
});
