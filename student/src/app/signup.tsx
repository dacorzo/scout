import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { AuthShell, type AuthShellHandle } from "@/components/AuthShell";
import { Eye, EyeOff } from "@/components/icons";
import { Text } from "@/components/Text";
import { Checkbox, Divider, EMAIL_RE, Field, FieldError, PrimaryButton, Progress, SocialButtons } from "@/components/ui";
import { colors, fonts, type } from "@/constants/theme";
import { authMessage, supabase, WEB_URL } from "@/lib/auth";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));
const MIN_PW = 8;

/**
 * Registro · 0 (Cuenta) — step 1 of 5. The two checkboxes gate the CTA; email and
 * password are checked when it's pressed. Creates the Supabase account; with "Confirm email" on,
 * it waits here until the student opens the link, then signs in and goes on to the registration.
 */
export default function Signup() {
  const shell = useRef<AuthShellHandle>(null);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false); // account created, the confirmation email is on its way
  const [social, setSocial] = useState(false);

  const emailOk = EMAIL_RE.test(email.trim());
  const pwOk = pw.length >= MIN_PW;
  const ready = adult && terms;

  const next = () => shell.current?.leave(() => router.push("/register"));
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo salió mal. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    setTried(true);
    if (!ready || !emailOk || !pwOk) return;
    run(async () => {
      const { data, error: e } = await supabase.auth.signUp({ email: email.trim(), password: pw, options: WEB_URL ? { emailRedirectTo: WEB_URL } : undefined });
      if (e) throw new Error(authMessage(e.message));
      // Supabase answers an existing email with a user that has no identities
      if (data.user && data.user.identities?.length === 0) throw new Error("Ya existe una cuenta con este correo. Inicia sesión.");
      if (data.session) next();
      else setWaiting(true);
    });
  };
  // The link was opened (on the phone or the computer): sign in with what they typed
  const confirmed = () =>
    run(async () => {
      const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
      if (e) throw new Error(e.message.toLowerCase().includes("not confirmed") ? "Todavía no vemos tu correo confirmado. Abre el enlace y vuelve a intentarlo." : authMessage(e.message));
      next();
    });
  const resend = () =>
    run(async () => {
      const { error: e } = await supabase.auth.resend({ type: "signup", email: email.trim() });
      if (e) throw new Error(authMessage(e.message));
      setNotice("Te enviamos otro enlace.");
    });

  if (waiting) {
    return (
      <AuthShell
        ref={shell}
        onBack={() => setWaiting(false)}
        bannerHeight={340}
        cardTop={300}
        hero={{ source: require("@/assets/images/hero-signup.jpg"), left: -360, top: 0, width: 1029, height: 340 }}
      >
        <Progress current={1} />
        <Text style={[type.display, { fontSize: 32, lineHeight: 34, letterSpacing: -0.96, color: colors.offWhite, marginTop: 22, marginBottom: 14 }]} accessibilityRole="header">
          Confirma tu correo
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 22, color: colors.offWhite }}>
          Te mandamos un enlace a <Text style={{ fontFamily: fonts.semibold, color: colors.lime, fontSize: 15 }}>{email.trim()}</Text>. Ábrelo y regresa aquí para seguir con tu perfil.
        </Text>
        {error && <FieldError>{error}</FieldError>}
        {notice && <Text variant="small" style={{ color: colors.lime, marginTop: 8 }}>{notice}</Text>}
        <PrimaryButton title={busy ? "Revisando…" : "Ya lo confirmé"} disabled={busy} style={{ marginTop: 20 }} onPress={confirmed} />
        <Text onPress={resend} accessibilityRole="button" style={{ textAlign: "center", marginTop: 16, color: colors.lime, fontFamily: fonts.semibold, fontSize: 15 }}>
          Reenviar el correo
        </Text>
      </AuthShell>
    );
  }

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

      {error && <FieldError>{error}</FieldError>}
      <PrimaryButton title={busy ? "Creando…" : "Crear cuenta"} disabled={!ready || busy} style={{ marginTop: 18 }} onPress={submit} />
      <Text variant="small" style={{ textAlign: "center", color: colors.textMuted, marginTop: 8, fontSize: 12, fontFamily: fonts.light }}>
        Te mandaremos un correo para confirmar tu cuenta.
      </Text>

      <Divider label="o continúa con" />
      <SocialButtons height={46} google="Continuar con Google" apple="Continuar con Apple" onPress={() => (ready ? setSocial(true) : setTried(true))} />
      {tried && !ready && <FieldError>Marca las dos casillas para continuar.</FieldError>}
      {social && (
        <Text variant="small" style={{ color: colors.textMuted, marginTop: 8 }}>
          Google y Apple llegan pronto. Por ahora crea tu cuenta con tu correo.
        </Text>
      )}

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
