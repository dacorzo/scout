import * as Haptics from "expo-haptics";

/** A short "success" buzz: applied to a job, sent a Super like, accepted an offer. Silently skipped where unsupported. */
export function exito() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => null);
}
