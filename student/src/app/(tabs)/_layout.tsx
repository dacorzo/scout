import { Tabs } from "expo-router";
import { useEffect } from "react";
import { Alert } from "react-native";

import { BottomNav, type Tab } from "@/components/BottomNav";
import { colors } from "@/constants/theme";
import { store, useStudent } from "@/lib/student-store";

const ROUTE: Record<Tab, string> = { inicio: "home", descubrir: "discover", guardadas: "saved", perfil: "profile" };
const TAB: Record<string, Tab> = { home: "inicio", discover: "descubrir", saved: "guardadas", profile: "perfil" };

/** Student tabs: Inicio · Descubrir · Guardadas · Perfil, with the custom bottom nav. */
export default function TabsLayout() {
  // Live accounts: something the backend refused (e.g. the 6th prioridad of the week), shown once
  const { error } = useStudent();
  useEffect(() => {
    if (!error) return;
    Alert.alert("No se pudo enviar", error);
    store.clearError();
  }, [error]);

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
