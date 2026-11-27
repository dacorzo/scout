"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ScoutLogo } from "@/components/scout-logo";
import { createClient } from "@/lib/supabase/client";

const TOTAL_STEPS = 5;
const CURRENT_STEP = 1;
const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "sent" }
  | { kind: "error"; message: string };

export function SignUpScreen() {
  const reduceMotion = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isAdult, setIsAdult] = useState(false);
  const [acceptsTerms, setAcceptsTerms] = useState(false);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const emailError =
    touched && !EMAIL_RE.test(email) ? "Ingresa un correo válido." : null;
  const passwordError =
    touched && password.length < MIN_PASSWORD
      ? `Usa al menos ${MIN_PASSWORD} caracteres.`
      : null;
  const canSubmit = isAdult && acceptsTerms && status.kind !== "loading";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!canSubmit || !EMAIL_RE.test(email) || password.length < MIN_PASSWORD) {
      return;
    }
    setStatus({ kind: "loading" });
    const { error } = await createClient().auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/registro/perfil` },
    });
    setStatus(error ? { kind: "error", message: error.message } : { kind: "sent" });
  }

  async function handleOAuth(provider: "google" | "apple") {
    const { error } = await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/registro/perfil` },
    });
    if (error) setStatus({ kind: "error", message: error.message });
  }

  return (
    <div className="min-h-dvh bg-[#103713] text-[#f5f5f0]">
      <div className="relative mx-auto flex min-h-dvh max-w-[430px] flex-col">
        {/* Banner — top ~40% */}
        <div className="relative h-[40dvh] min-h-[260px] w-full shrink-0 overflow-hidden">
          <Image
            src="/registro/totem-banner.jpg"
            alt="Tótem con un águila en un bosque de noche"
            fill
            priority
            sizes="430px"
            className="object-cover object-[39%_center]"
          />
          <div className="absolute inset-x-0 top-0 flex justify-center pt-[max(env(safe-area-inset-top),16px)]">
            <div className="mt-2 rounded-full bg-[#103713] px-4 py-2">
              <ScoutLogo />
            </div>
          </div>
        </div>

        {/* Card — slides up over the illustration */}
        <motion.main
          initial={reduceMotion ? false : { y: 48 }}
          animate={{ y: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 30, delay: 0.1 }}
          className="relative z-10 -mt-8 flex flex-1 flex-col rounded-t-[28px] bg-[#103713] px-6 pt-6 pb-[max(env(safe-area-inset-bottom),24px)]"
        >
          <ProgressBar current={CURRENT_STEP} total={TOTAL_STEPS} />

          <h1 className="mt-6 text-[34px] leading-[1.05] font-extrabold tracking-[-0.03em]">
            Crea tu cuenta
          </h1>

          <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col">
            <Field label="Correo electrónico" htmlFor="email" error={emailError}>
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!emailError}
                className={inputClass(!!emailError)}
              />
            </Field>

            <Field
              label="Contraseña"
              htmlFor="password"
              error={passwordError}
              hint={`Mínimo ${MIN_PASSWORD} caracteres`}
              className="mt-4"
            >
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  minLength={MIN_PASSWORD}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={!!passwordError}
                  className={`${inputClass(!!passwordError)} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-[#f5f5f0]/60 transition-colors hover:text-[#f5f5f0] focus-visible:text-[#abeb68] focus-visible:outline-none"
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </Field>

            <div className="mt-6 flex flex-col gap-4">
              <Checkbox id="adult" checked={isAdult} onChange={setIsAdult}>
                Tengo 18 años o más.
              </Checkbox>
              <Checkbox id="terms" checked={acceptsTerms} onChange={setAcceptsTerms}>
                Leí y acepto el{" "}
                <Link href="/aviso-de-privacidad" className={linkClass}>
                  Aviso de privacidad
                </Link>{" "}
                y los{" "}
                <Link href="/terminos" className={linkClass}>
                  Términos
                </Link>
                .
              </Checkbox>
            </div>

            <button
              type="submit"
              disabled={!canSubmit}
              className="mt-7 h-14 w-full rounded-2xl bg-[#abeb68] text-base font-bold text-[#0d0d0d] transition-[opacity,transform] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#abeb68]"
            >
              {status.kind === "loading" ? "Creando cuenta…" : "Crear cuenta"}
            </button>

            <p
              aria-live="polite"
              className={`mt-3 text-center text-[13px] font-normal ${
                status.kind === "error"
                  ? "text-[#ff8a7a]"
                  : status.kind === "sent"
                    ? "text-[#abeb68]"
                    : "text-[#f5f5f0]/55"
              }`}
            >
              {status.kind === "error"
                ? status.message
                : status.kind === "sent"
                  ? `Listo. Revisa ${email} para confirmar tu cuenta.`
                  : "Te mandaremos un correo para confirmar tu cuenta."}
            </p>
          </form>

          <div className="my-7 flex items-center gap-3" role="separator">
            <span className="h-px flex-1 bg-[#f5f5f0]/15" />
            <span className="text-[13px] font-normal text-[#f5f5f0]/55">o continúa con</span>
            <span className="h-px flex-1 bg-[#f5f5f0]/15" />
          </div>

          <div className="flex flex-col gap-3">
            <OAuthButton onClick={() => handleOAuth("google")} icon={<GoogleIcon />}>
              Continuar con Google
            </OAuthButton>
            <OAuthButton onClick={() => handleOAuth("apple")} icon={<AppleIcon />}>
              Continuar con Apple
            </OAuthButton>
          </div>

          <p className="mt-auto pt-8 text-center text-[15px]">
            ¿Ya tienes cuenta?{" "}
            <Link href="/login" className="font-bold text-[#abeb68] hover:underline underline-offset-4">
              Inicia sesión
            </Link>
          </p>
        </motion.main>
      </div>
    </div>
  );
}

/* ---------- pieces ---------- */

const linkClass =
  "font-medium text-[#abeb68] underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none";

function inputClass(invalid: boolean) {
  return [
    "h-14 w-full rounded-xl border bg-[#0b2a0e] px-4 text-base text-[#f5f5f0]",
    "placeholder:text-[#f5f5f0]/35 caret-[#abeb68] outline-none transition-colors",
    invalid
      ? "border-[#ff8a7a]/70 focus:border-[#ff8a7a]"
      : "border-[#3d6b3f] hover:border-[#4f8551] focus:border-[#abeb68]",
  ].join(" ");
}

function ProgressBar({ current, total }: { current: number; total: number }) {
  return (
    <div>
      <div
        className="flex gap-1.5"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-label={`Paso ${current} de ${total}`}
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full ${
              i < current ? "bg-[#abeb68]" : "bg-[#f5f5f0]/15"
            }`}
          />
        ))}
      </div>
      <p className="mt-2 text-xs font-normal text-[#f5f5f0]/55">
        Paso {current} de {total} · Cuenta
      </p>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string | null;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-2 block text-sm text-[#f5f5f0]/80">
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p
          className={`mt-1.5 text-xs font-normal ${
            error ? "text-[#ff8a7a]" : "text-[#f5f5f0]/50"
          }`}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

function Checkbox({
  id,
  checked,
  onChange,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="relative mt-px flex size-[22px] shrink-0">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute inset-0 cursor-pointer appearance-none rounded-md border border-[#3d6b3f] bg-[#0b2a0e] transition-colors checked:border-[#abeb68] checked:bg-[#abeb68] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#abeb68]"
        />
        <svg
          viewBox="0 0 16 16"
          className="pointer-events-none relative m-auto size-3.5 text-[#0d0d0d] opacity-0 peer-checked:opacity-100"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M3 8.5 6.5 12 13 4.5" />
        </svg>
      </span>
      <label htmlFor={id} className="cursor-pointer text-[15px] leading-snug">
        {children}
      </label>
    </div>
  );
}

function OAuthButton({
  onClick,
  icon,
  children,
}: {
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-14 w-full items-center justify-center gap-3 rounded-xl border border-[#f5f5f0]/80 text-base font-medium text-[#f5f5f0] transition-colors hover:bg-[#f5f5f0]/5 active:bg-[#f5f5f0]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#abeb68]"
    >
      {icon}
      {children}
    </button>
  );
}

/* ---------- icons ---------- */

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6A17.3 17.3 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8h-4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8Z" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
      <path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9a4.8 4.8 0 0 0-3.8-2c-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9a5 5 0 0 0-4.2 2.6c-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.4.8c1.4 0 2.3-1.3 3.1-2.5a11 11 0 0 0 1.4-2.9 4.5 4.5 0 0 1-2.6-4.1ZM13.9 5c.7-.9 1.2-2 1-3.2-1 0-2.2.7-3 1.5a4.2 4.2 0 0 0-1 3.1c1.1.1 2.3-.6 3-1.4Z" />
    </svg>
  );
}
