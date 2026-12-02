import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { AuthShell, type AuthShellHandle } from "@/components/AuthShell";
import { Eye, EyeOff } from "@/components/icons";
import { Text } from "@/components/Text";
import { Divider, EMAIL_RE, Field, FieldError, PrimaryButton, SocialButtons, TextButton } from "@/components/ui";
import { colors, fonts, type } from "@/constants/theme";
import { store } from "@/lib/student-store";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

/** Log in — Student. Mock auth: a valid email + password goes to the student home. */
export default function Login() {
  const shell = useRef<AuthShellHandle>(null);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [tried, setTried] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const emailError = tried && !EMAIL_RE.test(email.trim()) ? "Revisa tu correo, parece incompleto." : null;
  const pwError = tried && !pw ? "Escribe tu contraseña." : null;

  // Mock auth: any email opens the demo account (Ana), fresh
  const enter = () => {
    store.startDemo();
    shell.current?.leave(() => router.replace("/home"));
  };
  const submit = () => {
    setTried(true);
    if (!EMAIL_RE.test(email.trim()) || !pw) return;
    enter();
  };

  return (
    <AuthShell
      ref={shell}
      onBack={goBack}
      bannerHeight={343}
      cardTop={323}
      // Lookout-tower badge, zoomed so the ring stays outside the banner
      hero={{ source: require("@/assets/images/hero-login.jpg"), left: -105, top: -105, width: 600, height: 600 }}
    >
      <Text style={[type.display, { fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite, marginBottom: 16 }]} accessibilityRole="header">
        Hola de nuevo.
      </Text>

      <View style={{ gap: 12 }}>
        <View>
          <Field
            height={48}
            placeholder="Correo"
            accessibilityLabel="Correo"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            invalid={!!emailError}
          />
          {emailError && <FieldError>{emailError}</FieldError>}
        </View>
        <View>
          <Field
            height={48}
            placeholder="Contraseña"
            accessibilityLabel="Contraseña"
            value={pw}
            onChangeText={setPw}
            secureTextEntry={!showPw}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            invalid={!!pwError}
            right={
              <Pressable onPress={() => setShowPw((s) => !s)} accessibilityRole="button" accessibilityLabel={showPw ? "Ocultar contraseña" : "Mostrar contraseña"} accessibilityState={{ selected: showPw }} hitSlop={6}>
                {({ pressed }) => (showPw ? <EyeOff color={pressed ? colors.lime : colors.placeholder} /> : <Eye color={pressed ? colors.lime : colors.placeholder} />)}
              </Pressable>
            }
          />
          {pwError && <FieldError>{pwError}</FieldError>}
        </View>
      </View>

      <View style={{ alignItems: "flex-start", marginTop: 10 }}>
        <TextButton title="¿Olvidaste tu contraseña?" onPress={() => setResetSent(true)} />
      </View>
      {resetSent && (
        <Text variant="small" accessibilityLiveRegion="polite" style={{ color: colors.textMuted, marginTop: 8 }}>
          Si tu correo está registrado, te enviaremos un enlace para restablecer tu contraseña.
        </Text>
      )}

      <PrimaryButton title="Iniciar sesión" style={{ marginTop: 16 }} onPress={submit} />

      <Divider label="o continúa con" />
      <SocialButtons google="Continuar con Google" apple="Continuar con Apple" onPress={enter} />

      <View style={{ flex: 1, minHeight: 24 }} />
      <Text style={{ textAlign: "center", fontSize: 15, color: colors.offWhite }}>
        ¿No tienes cuenta?{" "}
        <Text onPress={() => router.replace("/signup")} accessibilityRole="link" style={{ color: colors.lime, fontFamily: fonts.semibold, fontSize: 15 }}>
          Crear cuenta
        </Text>
      </Text>
    </AuthShell>
  );
}
