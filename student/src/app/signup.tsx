import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { AuthShell, type AuthShellHandle } from "@/components/AuthShell";
import { Eye, EyeOff } from "@/components/icons";
import { Text } from "@/components/Text";
import { Checkbox, Divider, EMAIL_RE, Field, FieldError, PrimaryButton, Progress, SocialButtons } from "@/components/ui";
import { colors, fonts, type } from "@/constants/theme";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));
const MIN_PW = 8;

/**
 * Registro · 0 (Cuenta) — step 1 of 5. The two checkboxes gate the CTA; email and
 * password are checked when it's pressed. Mock: no account is created yet.
 */
export default function Signup() {
  const shell = useRef<AuthShellHandle>(null);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [tried, setTried] = useState(false);

  const emailOk = EMAIL_RE.test(email.trim());
  const pwOk = pw.length >= MIN_PW;
  const ready = adult && terms;

  const next = () => shell.current?.leave(() => router.push("/register"));
  const submit = () => {
    setTried(true);
    if (!ready || !emailOk || !pwOk) return;
    next();
  };

  return (
    <AuthShell
      ref={shell}
      onBack={goBack}
      bannerHeight={340}
      cardTop={300}
      hero={{ source: require("@/assets/images/hero-signup.jpg"), left: -360, top: 0, width: 1029, height: 340 }}
    >
      <Progress current={1} />
      <Text style={[type.display, { fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite, marginTop: 22, marginBottom: 14 }]} accessibilityRole="header">
        Crea tu cuenta
      </Text>

      <View style={{ gap: 12 }}>
        <View>
          <Field
            height={46}
            placeholder="Correo electrónico"
            accessibilityLabel="Correo electrónico"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            invalid={tried && !emailOk}
          />
          {tried && !emailOk && <FieldError>Revisa tu correo, parece incompleto.</FieldError>}
        </View>
        <View>
          <Field
            height={46}
            placeholder={`Contraseña (mín. ${MIN_PW} caracteres)`}
            accessibilityLabel="Contraseña"
            value={pw}
            onChangeText={setPw}
            secureTextEntry={!showPw}
            autoComplete="new-password"
            textContentType="newPassword"
            invalid={tried && !pwOk}
            right={
              <Pressable onPress={() => setShowPw((s) => !s)} accessibilityRole="button" accessibilityLabel={showPw ? "Ocultar contraseña" : "Mostrar contraseña"} accessibilityState={{ selected: showPw }} hitSlop={6}>
                {({ pressed }) => (showPw ? <EyeOff color={pressed ? colors.lime : colors.placeholder} /> : <Eye color={pressed ? colors.lime : colors.placeholder} />)}
              </Pressable>
            }
          />
          {tried && !pwOk && <FieldError>Usa al menos {MIN_PW} caracteres.</FieldError>}
        </View>
      </View>

      <View style={{ gap: 14, marginTop: 16 }}>
        <Checkbox checked={adult} onChange={setAdult} label="Tengo 18 años o más">
          <Text style={{ fontSize: 14, color: colors.offWhite }}>Tengo 18 años o más.</Text>
        </Checkbox>
        <Checkbox checked={terms} onChange={setTerms} label="Leí y acepto el Aviso de privacidad y los Términos">
          {/* Links are styled but inert until the legal pages exist */}
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.offWhite }}>
            Leí y acepto el <Text style={{ color: colors.lime, fontFamily: fonts.semibold, fontSize: 14 }}>Aviso de privacidad</Text> y los{" "}
            <Text style={{ color: colors.lime, fontFamily: fonts.semibold, fontSize: 14 }}>Términos</Text>.
          </Text>
        </Checkbox>
      </View>

      <PrimaryButton title="Crear cuenta" disabled={!ready} style={{ marginTop: 18 }} onPress={submit} />
      <Text variant="small" style={{ textAlign: "center", color: colors.textMuted, marginTop: 8, fontSize: 12, fontFamily: fonts.light }}>
        Te mandaremos un correo para confirmar tu cuenta.
      </Text>

      <Divider label="o continúa con" />
      <SocialButtons height={46} google="Continuar con Google" apple="Continuar con Apple" onPress={ready ? next : () => setTried(true)} />
      {tried && !ready && <FieldError>Marca las dos casillas para continuar.</FieldError>}

      <View style={{ flex: 1, minHeight: 20 }} />
      <Text style={{ textAlign: "center", fontSize: 15, color: colors.offWhite, marginTop: 12 }}>
        ¿Ya tienes cuenta?{" "}
        <Text onPress={() => router.replace("/login")} accessibilityRole="link" style={{ color: colors.lime, fontFamily: fonts.semibold, fontSize: 15 }}>
          Inicia sesión
        </Text>
      </Text>
    </AuthShell>
  );
}
