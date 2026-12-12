"use server";

import type { AuthError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { HOME, safeNext } from "@/lib/auth/routes";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string; email?: string; name?: string };

const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MESSAGES: Record<string, string> = {
  invalid_credentials: "Correo o contraseña incorrectos.",
  email_not_confirmed: "Confirma tu correo antes de entrar. Revisa tu bandeja de entrada.",
  user_already_exists: "Ya existe una cuenta con ese correo.",
  email_exists: "Ya existe una cuenta con ese correo.",
  weak_password: `La contraseña es muy débil. Usa al menos ${MIN_PASSWORD} caracteres.`,
  same_password: "La nueva contraseña debe ser distinta de la anterior.",
  email_address_invalid: "Ese correo no es válido o su dominio no recibe correos. Usa una dirección real.",
  // Supabase's built-in mailer only sends to the project's team until custom SMTP is set up.
  email_address_not_authorized: "Por ahora no podemos enviar correos a esa dirección. Inténtalo más tarde.",
  over_email_send_rate_limit: "Se enviaron demasiados correos. Espera unos minutos e inténtalo de nuevo.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
  signup_disabled: "El registro está desactivado.",
};

function describe(error: AuthError): string {
  if (!error.code || !MESSAGES[error.code]) console.error("[auth]", error.code, error.message);
  return (error.code && MESSAGES[error.code]) || "No se pudo completar. Inténtalo de nuevo.";
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// Absolute URL for links in emails, based on the site the request came from.
async function siteUrl(path: string) {
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || h.get("origin") || `http://${h.get("host")}`;
  return new URL(path, origin).toString();
}

// Whether the Google provider is switched on in Supabase. Without this check an
// unconfigured provider sends the user to a raw JSON error page.
async function googleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
      next: { revalidate: 60 },
    });
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    return Boolean(settings.external?.google);
  } catch {
    return false;
  }
}

export async function signInWithGoogle(_prev: AuthState, form: FormData): Promise<AuthState> {
  if (!(await googleEnabled())) return { error: "El acceso con Google todavía no está disponible." };

  const next = safeNext(form.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: await siteUrl(`/auth/confirm?next=${encodeURIComponent(next)}`) },
  });
  if (error || !data.url) return { error: "No se pudo conectar con Google. Inténtalo de nuevo." };
  redirect(data.url);
}

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = field(form, "email");
  const password = String(form.get("password") ?? "");
  if (!EMAIL_RE.test(email) || !password) return { error: "Escribe tu correo y tu contraseña.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: describe(error), email };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const name = field(form, "name").slice(0, 120);
  const email = field(form, "email");
  const password = String(form.get("password") ?? "");
  const keep = { email, name };

  if (!name) return { error: "Escribe tu nombre.", ...keep };
  if (!EMAIL_RE.test(email)) return { error: "Ese correo no es válido.", ...keep };
  if (password.length < MIN_PASSWORD) return { error: `La contraseña necesita al menos ${MIN_PASSWORD} caracteres.`, ...keep };
  if (form.get("terms") !== "on") return { error: "Acepta los términos para crear la cuenta.", ...keep };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name }, emailRedirectTo: await siteUrl(`/auth/confirm?next=${HOME}`) },
  });
  if (error) return { error: describe(error), ...keep };
  // With email confirmation on, an existing address comes back without identities.
  if (data.user && data.user.identities?.length === 0) return { error: MESSAGES.user_already_exists, ...keep };
  if (data.session) redirect(HOME);
  return { message: `Te enviamos un correo a ${email}. Abre el enlace para activar tu cuenta.`, ...keep };
}

export async function requestPasswordReset(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = field(form, "email");
  if (!EMAIL_RE.test(email)) return { error: "Ese correo no es válido.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: await siteUrl("/auth/confirm?next=/nueva-clave"),
  });
  if (error && error.code?.startsWith("over_")) return { error: describe(error), email };
  // Same answer whether or not the account exists.
  return { message: `Si hay una cuenta con ${email}, te llegará un enlace para cambiar la contraseña.`, email };
}

export async function updatePassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const password = String(form.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return { error: `La contraseña necesita al menos ${MIN_PASSWORD} caracteres.` };
  if (password !== form.get("confirm")) return { error: "Las contraseñas no coinciden." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: describe(error) };
  redirect(HOME);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
