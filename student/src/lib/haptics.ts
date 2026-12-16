import * as Haptics from "expo-haptics";

/** A short "success" buzz: applied to a job, sent a Super like, accepted an offer. Silently skipped where unsupported. */
export function exito() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => null);
}

/** Levantar algo para arrastrarlo (y soltarlo). */
export function levantar() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => null);
}

/** Un «tic» al pasar sobre otro lugar mientras se arrastra. */
export function tic() {
  Haptics.selectionAsync().catch(() => null);
}
