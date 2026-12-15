import { Inter_300Light, Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_900Black } from "@expo-google-fonts/inter";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { SplashOverlay } from "@/components/SplashOverlay";
import { WebFrame } from "@/components/WebFrame";
import { colors } from "@/constants/theme";

// Keep the native splash (real builds) up until our in-app splash is on screen
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_300Light, Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_900Black,
  });
  const ready = loaded || !!error; // if fonts fail, go on with the system font rather than a stuck splash
  const [splashDone, setSplashDone] = useState(false);

  // The in-app splash looks exactly like the native one, so hand over right away
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.forest }}>
      <StatusBar style="light" />
      {/* In a wide browser window: a centred phone-width column (nothing changes on the phone) */}
      <WebFrame>
        {/* Screens wait for the fonts, so text never flashes in the system font */}
        {ready && <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.forest } }} />}
        {!splashDone && <SplashOverlay ready={ready} onDone={() => setSplashDone(true)} />}
      </WebFrame>
    </GestureHandlerRootView>
  );
}
