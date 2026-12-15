import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { showAlert } from "@/lib/alert";
import Animated, { Easing, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CompanySheet } from "@/components/CompanySheet";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Confetti } from "@/components/Confetti";
import { BackArrow, CompanyRow, Headline, MessageCard, StatusButton, StatusHeader, statusStyles } from "@/components/StatusScreen";
import { SuccessScreen } from "@/components/SuccessScreen";
import { colors, fonts } from "@/constants/theme";
import { findJob, money } from "@/lib/jobs";
import { rise } from "@/lib/motion";
import { errorMessage } from "@/lib/api";
import { refreshAll } from "@/lib/auth";
import { exito } from "@/lib/haptics";
import { answerOffer, fetchOffer, type LiveOffer } from "@/lib/live";
import { OFFERS, UNDO_ACCEPT_MS } from "@/lib/offers";
import { store, useStudent } from "@/lib/student-store";

const YELLOW = "#ffd666"; // deadline

/**
 * Oferta — the company made an offer (`/offer?id=v3`). Opened from the Oferta application on
 * Inicio, the offer notification or "Ver oferta" in the vacancy detail.
 * Accept → confirm → summit success with confetti and a 10 s "Deshacer". Reject → confirm → back.
 */
export default function OfferScreen() {
  const student = useStudent();
  // Real accounts: the offer the company sent through the backend
  return student.account === "live" ? <LiveOfferScreen /> : <DemoOfferScreen />;
}

function DemoOfferScreen() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const job = id ? findJob(id) : undefined;
  const offer = id ? OFFERS[id] : undefined;
  const response = id ? student.offers[id] : undefined;
  const firstName = student.profile.name.trim().split(/\s+/)[0] ?? "";

  const [asking, setAsking] = useState<null | "accept" | "decline">(null);
  const [justAccepted, setJustAccepted] = useState(false); // shows the success screen (with Deshacer) right after accepting

  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));
  const home = () => router.navigate("/home");

  if (!job || !offer) {
    return (
      <View style={[statusStyles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        <Headline title="Esta oferta ya no está disponible" />
      </View>
    );
  }

  if (justAccepted && response === "accepted") {
    return (
      <SuccessScreen
        title="¡Felicidades!"
        message={`Aceptaste la oferta de ${job.company}. Se pondrán en contacto contigo para los siguientes pasos.`}
        primary={{ label: "Volver al inicio", onPress: home }}
        extra={
          <UndoAccept
            onUndo={() => {
              store.respondOffer(job.id, null);
              setJustAccepted(false);
            }}
          />
        }
        overlay={<Confetti />}
      />
    );
  }

  const avatar = job.avatar ?? { bg: colors.cardRaised, color: colors.lime };
  const tiles: [string, string][] = [
    ["Inicio", offer.start],
    ["Duración", offer.duration],
    ["Horario", offer.hours],
    ["Modalidad", offer.modality],
  ];

  return (
    <View style={statusStyles.screen}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24, paddingBottom: Math.max(32, insets.bottom + 12) }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={rise(0, 450)}>
          <StatusHeader onBack={back} label="Oferta" bg={colors.lime} color={colors.ink} />
          <CompanyRow company={job.company} role={job.title} bg={avatar.bg} color={avatar.color} />
          <Headline
            title={response === "accepted" ? "¡Oferta aceptada!" : response === "declined" ? "Oferta rechazada" : `¡Tienes una oferta${firstName ? `, ${firstName}` : ""}!`}
          />

          <View style={styles.pay} accessible accessibilityLabel={`Apoyo mensual: ${money(offer.pay)} ${offer.payNote}`}>
            <Text style={styles.payLabel}>Apoyo mensual</Text>
            <Text style={styles.payValue}>{money(offer.pay)}</Text>
            <Text style={styles.payNote}>{offer.payNote}</Text>
          </View>

          <View style={styles.tiles}>
            {tiles.map(([label, value]) => (
              <View key={label} style={styles.tile} accessible accessibilityLabel={`${label}: ${value}`}>
                <Text style={styles.tileLabel}>{label}</Text>
                <Text style={styles.tileValue}>{value}</Text>
              </View>
            ))}
          </View>

          {!response && (
            <View style={styles.deadline}>
              <Text style={styles.days}>{offer.daysLeft}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.deadlineTitle}>{offer.daysLeft === 1 ? "día para responder" : "días para responder"}</Text>
                <Text style={styles.deadlineSub}>Fecha límite: {offer.deadline}</Text>
              </View>
            </View>
          )}

          {response && (
            <View style={[styles.answered, response === "accepted" ? { backgroundColor: colors.lime } : { backgroundColor: "rgba(245,245,240,0.08)" }]}>
              <Text style={[styles.answeredText, { color: response === "accepted" ? colors.ink : colors.textMuted }]}>
                {response === "accepted"
                  ? `Aceptaste esta oferta. ${job.company} se pondrá en contacto contigo.`
                  : "Rechazaste esta oferta."}
              </Text>
            </View>
          )}

          <MessageCard message={offer.message} />
        </Animated.View>

        <View style={{ flex: 1, minHeight: 28 }} />

        <Animated.View entering={rise(150, 450)} style={{ gap: 10 }}>
          {!response ? (
            <>
              <StatusButton lime label="Aceptar oferta" onPress={() => setAsking("accept")} />
              <Pressable onPress={() => setAsking("decline")} accessibilityRole="button" style={({ pressed }) => [styles.reject, pressed && { backgroundColor: "rgba(255,155,133,0.08)" }]}>
                <Text style={styles.rejectText}>Rechazar oferta</Text>
              </Pressable>
            </>
          ) : (
            <StatusButton label="Volver al inicio" onPress={home} />
          )}
        </Animated.View>
      </ScrollView>

      <ConfirmDialog
        visible={asking === "accept"}
        title="¿Aceptar la oferta?"
        body={`Le confirmaremos a ${job.company} que aceptas ${job.title}. Tendrás 10 segundos para deshacerlo.`}
        confirmLabel="Sí, aceptar oferta"
        cancelLabel="Todavía no"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          exito();
          store.respondOffer(job.id, "accepted");
          setJustAccepted(true);
        }}
      />
      <ConfirmDialog
        visible={asking === "decline"}
        tone="danger"
        title="¿Rechazar la oferta?"
        body={`${job.company} ya no te tendrá en cuenta para ${job.title}. No podrás deshacerlo.`}
        confirmLabel="Sí, rechazar oferta"
        cancelLabel="Mejor no"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          store.respondOffer(job.id, "declined");
        }}
      />
    </View>
  );
}

function LiveOfferScreen() {
  const insets = useSafeAreaInsets();
  const student = useStudent();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const pid = id ? student.pids[id] : undefined;
  const job = id ? findJob(id) : undefined;
  const firstName = student.profile.name.trim().split(/\s+/)[0] ?? "";
  const [offer, setOffer] = useState<LiveOffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<null | "accept" | "decline">(null);
  const [justAccepted, setJustAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);

  const load = useCallback(() => {
    if (!pid) return;
    fetchOffer(pid)
      .then((o) => (o ? setOffer(o) : setError("Esta oferta ya no está disponible.")))
      .catch((e) => setError(errorMessage(e)));
  }, [pid]);
  useEffect(load, [load]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));
  const home = () => router.navigate("/home");

  if (!pid || error || !offer) {
    return (
      <View style={[statusStyles.screen, { paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24 }]}>
        <BackArrow onPress={back} />
        {pid && !error ? <ActivityIndicator color={colors.lime} style={{ marginTop: 80 }} accessibilityLabel="Cargando tu oferta" /> : <Headline title="Esta oferta ya no está disponible" sub={error ?? ""} />}
      </View>
    );
  }

  if (justAccepted) {
    return (
      <SuccessScreen
        title="¡Felicidades!"
        message={`Aceptaste la oferta de ${offer.company}. Se pondrán en contacto contigo para los siguientes pasos.`}
        primary={{ label: "Volver al inicio", onPress: home }}
        overlay={<Confetti />}
      />
    );
  }

  const responder = async (r: "aceptar" | "rechazar") => {
    setAsking(null);
    setBusy(true);
    try {
      await answerOffer(offer.pid, r);
      if (id) store.respondOffer(id, r === "aceptar" ? "accepted" : "declined");
      void refreshAll({ feed: false });
      if (r === "aceptar") {
        exito();
        setJustAccepted(true);
      }
      else load();
    } catch (e) {
      showAlert("No pudimos mandar tu respuesta", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const response = offer.state === "aceptada" ? "accepted" : offer.state === "rechazada" ? "declined" : null;
  const avatar = job?.avatar ?? { bg: colors.cardRaised, color: colors.lime };
  const tiles: [string, string][] = [
    ["Inicio", offer.start],
    ["Duración", offer.duration],
    ["Horario", offer.hours],
    ["Modalidad", offer.modality],
  ];

  return (
    <View style={statusStyles.screen}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: Math.max(54, insets.top + 10), paddingHorizontal: 24, paddingBottom: Math.max(32, insets.bottom + 12) }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={rise(0, 450)}>
          <StatusHeader onBack={back} label="Oferta" bg={colors.lime} color={colors.ink} />
          <CompanyRow company={offer.company} role={offer.role} bg={avatar.bg} color={avatar.color} logo={offer.logo} onPress={() => setCompanyOpen(true)} />
          <Headline
            title={response === "accepted" ? "¡Oferta aceptada!" : response === "declined" ? "Oferta rechazada" : offer.state === "vencida" ? "La oferta venció" : `¡Tienes una oferta${firstName ? `, ${firstName}` : ""}!`}
          />

          <View style={styles.pay} accessible accessibilityLabel={`Apoyo mensual: ${money(offer.pay)} ${offer.payNote}`}>
            <Text style={styles.payLabel}>Apoyo mensual</Text>
            <Text style={styles.payValue}>{money(offer.pay)}</Text>
            <Text style={styles.payNote}>{offer.payNote}</Text>
          </View>

          <View style={styles.tiles}>
            {tiles.map(([label, value]) => (
              <View key={label} style={styles.tile} accessible accessibilityLabel={`${label}: ${value}`}>
                <Text style={styles.tileLabel}>{label}</Text>
                <Text style={styles.tileValue}>{value}</Text>
              </View>
            ))}
          </View>

          {offer.state === "pendiente" && (
            <View style={styles.deadline}>
              <Text style={styles.days}>{offer.daysLeft}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.deadlineTitle}>{offer.daysLeft === 1 ? "día para responder" : "días para responder"}</Text>
                <Text style={styles.deadlineSub}>Fecha límite: {offer.deadline}</Text>
              </View>
            </View>
          )}

          {response && (
            <View style={[styles.answered, response === "accepted" ? { backgroundColor: colors.lime } : { backgroundColor: "rgba(245,245,240,0.08)" }]}>
              <Text style={[styles.answeredText, { color: response === "accepted" ? colors.ink : colors.textMuted }]}>
                {response === "accepted" ? `Aceptaste esta oferta. ${offer.company} se pondrá en contacto contigo.` : "Rechazaste esta oferta."}
              </Text>
            </View>
          )}

          <MessageCard message={offer.message} />
        </Animated.View>

        <View style={{ flex: 1, minHeight: 28 }} />

        <Animated.View entering={rise(150, 450)} style={{ gap: 10 }}>
          {offer.state === "pendiente" ? (
            <>
              <StatusButton lime label={busy ? "Enviando…" : "Aceptar oferta"} onPress={() => !busy && setAsking("accept")} />
              <Pressable onPress={() => !busy && setAsking("decline")} accessibilityRole="button" style={({ pressed }) => [styles.reject, pressed && { backgroundColor: "rgba(255,155,133,0.08)" }]}>
                <Text style={styles.rejectText}>Rechazar oferta</Text>
              </Pressable>
            </>
          ) : (
            <StatusButton label="Volver al inicio" onPress={home} />
          )}
        </Animated.View>
      </ScrollView>

      <ConfirmDialog
        visible={asking === "accept"}
        title="¿Aceptar la oferta?"
        body={`Le confirmaremos a ${offer.company} que aceptas ${offer.role}. Ya no podrás cambiar tu respuesta.`}
        confirmLabel="Sí, aceptar oferta"
        cancelLabel="Todavía no"
        onCancel={() => setAsking(null)}
        onConfirm={() => responder("aceptar")}
      />
      <ConfirmDialog
        visible={asking === "decline"}
        tone="danger"
        title="¿Rechazar la oferta?"
        body={`${offer.company} ya no te tendrá en cuenta para ${offer.role}. No podrás deshacerlo.`}
        confirmLabel="Sí, rechazar oferta"
        cancelLabel="Mejor no"
        onCancel={() => setAsking(null)}
        onConfirm={() => responder("rechazar")}
      />
      {companyOpen && <CompanySheet company={offer.company} companyId={offer.companyId} standalone onClose={() => setCompanyOpen(false)} />}
    </View>
  );
}

/** "Deshacer" for 10 s: a line under the label shrinks to nothing, then the button fades out. */
function UndoAccept({ onUndo }: { onUndo: () => void }) {
  const [expired, setExpired] = useState(false);
  const left = useSharedValue(1);

  useEffect(() => {
    left.set(withTiming(0, { duration: UNDO_ACCEPT_MS, easing: Easing.linear }));
    const t = setTimeout(() => setExpired(true), UNDO_ACCEPT_MS);
    return () => clearTimeout(t);
  }, [left]);

  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: left.get() }] }));

  if (expired) return null;
  return (
    <Animated.View exiting={FadeOut.duration(500)}>
      <Pressable
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel="Deshacer, tienes 10 segundos"
        style={({ pressed }) => [styles.undo, pressed && { backgroundColor: "rgba(245,245,240,0.06)" }]}
      >
        <Text style={styles.undoText}>Deshacer</Text>
        <View style={styles.undoTrack}>
          <Animated.View style={[styles.undoLine, line]} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pay: { marginTop: 24, paddingVertical: 20, paddingHorizontal: 20, borderRadius: 20, backgroundColor: colors.lime },
  payLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  payValue: { marginTop: 2, fontFamily: fonts.black, fontSize: 44, lineHeight: 48, letterSpacing: -2, color: colors.ink },
  payNote: { marginTop: 4, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },

  tiles: { marginTop: 10, flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "48%", flexGrow: 1, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 20, backgroundColor: colors.card, gap: 4 },
  tileLabel: { fontFamily: fonts.light, fontSize: 13, color: colors.textMuted },
  tileValue: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, color: colors.offWhite },

  deadline: { marginTop: 14, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 20, borderWidth: 1.5, borderColor: YELLOW, flexDirection: "row", alignItems: "center", gap: 16 },
  days: { fontFamily: fonts.black, fontSize: 30, lineHeight: 34, color: YELLOW },
  deadlineTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.offWhite },
  deadlineSub: { marginTop: 2, fontFamily: fonts.regular, fontSize: 14, color: colors.textMuted },

  answered: { marginTop: 14, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 20 },
  answeredText: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },

  reject: { height: 54, borderRadius: 27, borderWidth: 1.5, borderColor: "rgba(255,155,133,0.45)", alignItems: "center", justifyContent: "center" },
  rejectText: { fontFamily: fonts.bold, fontSize: 17, color: "#ff9b85" },

  undo: { height: 54, borderRadius: 16, borderWidth: 1.5, borderColor: colors.offWhite, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  undoText: { fontFamily: fonts.bold, fontSize: 16, color: colors.offWhite },
  undoTrack: { position: "absolute", left: 18, right: 18, bottom: 9, height: 3, borderRadius: 1.5, backgroundColor: "rgba(245,245,240,0.15)", overflow: "hidden" },
  undoLine: { height: "100%", borderRadius: 1.5, backgroundColor: colors.lime, transformOrigin: "left" },
});
