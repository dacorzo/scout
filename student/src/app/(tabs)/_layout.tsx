import { Tabs } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import { showAlert } from "@/lib/alert";

import { BottomNav, type Tab } from "@/components/BottomNav";
import { colors } from "@/constants/theme";
import { refreshAll } from "@/lib/auth";
import { store, useStudent } from "@/lib/student-store";

const ROUTE: Record<Tab, string> = { inicio: "home", descubrir: "discover", guardadas: "saved", perfil: "profile" };
const TAB: Record<string, Tab> = { home: "inicio", discover: "descubrir", saved: "guardadas", profile: "perfil" };

/** Student tabs: Inicio · Descubrir · Guardadas · Perfil, with the custom bottom nav. */
export default function TabsLayout() {
  // Live accounts: something the backend refused (e.g. the 6th prioridad of the week), shown once
  const { error } = useStudent();
  useEffect(() => {
    if (!error) return;
    showAlert("No se pudo enviar", error);
    store.clearError();
  }, [error]);

  // Back in the app: whatever companies did meanwhile (invitations, notifications). Descubrir's
  // deck stays as it is; pulling down on a screen reloads it too.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void refreshAll({ feed: false });
    });
    return () => sub.remove();
  }, []);

  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: "fade", sceneStyle: { backgroundColor: colors.forest } }}
      tabBar={({ state, navigateToTab }) => (
        <BottomNav
          active={TAB[state.routes[state.index].name] ?? "inicio"}
          onPress={(tab) => {
            const route = state.routes.find((r) => r.name === ROUTE[tab]);
            if (route) navigateToTab(route.key);
            else console.log("[nav]", tab, "— pantalla pendiente");
          }}
        />
      )}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="saved" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
