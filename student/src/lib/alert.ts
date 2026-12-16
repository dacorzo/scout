import { Alert, Platform, type AlertButton } from "react-native";

/**
 * Alert.alert works on the phone but does nothing in a browser (react-native-web). `showAlert`
 * calls Alert.alert on the phone and, in a browser, shows the same message with <AlertHost />
 * (mounted once in the root layout). Buttons with onPress work in both.
 */
export type WebAlert = { id: number; title: string; message?: string; buttons: AlertButton[] };

let current: WebAlert | null = null;
let nextId = 1;
const listeners = new Set<(a: WebAlert | null) => void>();

function emit() {
  for (const l of listeners) l(current);
}

export function showAlert(title: string, message?: string, buttons?: AlertButton[]) {
  if (Platform.OS !== "web") return Alert.alert(title, message, buttons);
  current = { id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: "Entendido" }] };
  emit();
}

export function closeAlert(button?: AlertButton) {
  current = null;
  emit();
  button?.onPress?.();
}

export function subscribeAlert(fn: (a: WebAlert | null) => void) {
  listeners.add(fn);
  fn(current);
  return () => {
    listeners.delete(fn);
  };
}
