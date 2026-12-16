import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";

import { AuthShell, type AuthShellHandle } from "@/components/AuthShell";
import { Text } from "@/components/Text";
import { Field, FieldError, PrimaryButton, TextButton } from "@/components/ui";
import { colors, type } from "@/constants/theme";
import { authMessage, supabase } from "@/lib/auth";

/**
 * New password, opened from the link in Supabase's email ("¿Olvidaste tu contraseña?").
 * The link always opens the student app in a browser (EXPO_PUBLIC_WEB_URL): the session comes
 * in the address (#access_token=… or ?code=…), and with it the new password is saved.
 */
type Phase = "checking" | "ready" | "invalid" | "done";

async function sessionFromLink(): Promise<boolean> {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  if (hash.get("error") || url.searchParams.get("error")) return false;
  const access = hash.get("access_token");
  const refresh = hash.get("refresh_token");
  // The token stays out of the address bar and the browser's history
  window.history.replaceState(null, "", url.pathname);
  if (access && refresh) {
    const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
    return !error;
  }
  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return !error;
  }
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}

export default function Restablecer() {
  const shell = useRef<AuthShellHandle>(null);
  const [phase, setPhase] = useState<Phase>("checking");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    sessionFromLink()
      .then((ok) => setPhase(ok ? "ready" : "invalid"))
      .catch(() => setPhase("invalid"));
  }, []);

  const pwError = tried && pw.length < 8 ? "Usa al menos 8 caracteres." : null;
  const pw2Error = tried && !pwError && pw !== pw2 ? "Las contraseñas no coinciden." : null;

  const submit = async () => {
    setTried(true);
    if (pw.length < 8 || pw !== pw2 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: e } = await supabase.auth.updateUser({ password: pw });
      if (e) return setError(authMessage(e.message));
      await supabase.auth.signOut().catch(() => null);
      setPhase("done");
    } finally {
      setBusy(false);
    }
  };

  const toLogin = () => shell.current?.leave(() => router.replace("/login"));

  return (
    <AuthShell
      ref={shell}
      onBack={() => router.replace("/")}
      bannerHeight={343}
      cardTop={323}
      hero={{ source: require("@/assets/images/hero-login.jpg"), left: -105, top: -105, width: 600, height: 600 }}
    >
      <Text style={[type.display, { fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite, marginBottom: 16 }]} accessibilityRole="header">
        {phase === "done" ? "Listo." : "Nueva contraseña."}
      </Text>

      {phase === "checking" && <Text style={{ color: colors.textMuted }}>Revisando tu enlace…</Text>}

      {phase === "invalid" && (
        <View style={{ gap: 12 }}>
          <Text style={{ color: colors.bodyOnForest }}>
            Este enlace ya no sirve: puede que haya vencido o que ya lo hayas usado. Pide otro desde «¿Olvidaste tu contraseña?».
          </Text>
          <PrimaryButton title="Ir a iniciar sesión" onPress={toLogin} />
        </View>
      )}

      {phase === "ready" && (
        <View style={{ gap: 12 }}>
          <View>
            <Field
              height={48}
              placeholder="Contraseña nueva"
              accessibilityLabel="Contraseña nueva"
              value={pw}
              onChangeText={setPw}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              invalid={!!pwError}
            />
            {pwError && <FieldError>{pwError}</FieldError>}
          </View>
          <View>
            <Field
              height={48}
              placeholder="Repite la contraseña"
              accessibilityLabel="Repite la contraseña"
              value={pw2}
              onChangeText={setPw2}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={submit}
              invalid={!!pw2Error}
            />
            {pw2Error && <FieldError>{pw2Error}</FieldError>}
          </View>
          {error && <FieldError>{error}</FieldError>}
          <PrimaryButton title={busy ? "Guardando…" : "Guardar contraseña"} disabled={busy} style={{ marginTop: 4 }} onPress={submit} />
        </View>
      )}

      {phase === "done" && (
        <View style={{ gap: 12 }}>
          <Text style={{ color: colors.bodyOnForest }}>Cambiamos tu contraseña. Ya puedes entrar con la nueva, aquí o en la app.</Text>
          <PrimaryButton title="Iniciar sesión" onPress={toLogin} />
        </View>
      )}

      <View style={{ flex: 1, minHeight: 24 }} />
      {phase !== "done" && (
        <View style={{ alignItems: "center" }}>
          <TextButton title="Volver a iniciar sesión" onPress={toLogin} />
        </View>
      )}
    </AuthShell>
  );
}
