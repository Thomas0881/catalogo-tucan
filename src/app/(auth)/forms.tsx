"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, signIn, signUp, updatePassword, type AuthState } from "./actions";
import styles from "./auth.module.css";

function Feedback({ state }: { state: AuthState }) {
  if (state.error) return <p className={styles.error} role="alert">{state.error}</p>;
  if (state.message) return <p className={styles.message} role="status">{state.message}</p>;
  return null;
}

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(signIn, { error: notice });
  return (
    <form className={styles.form} action={action}>
      <Feedback state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <label className={styles.label}>
        Correo
        <input className={styles.input} name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      </label>
      <label className={styles.label}>
        Contraseña
        <input className={styles.input} name="password" type="password" autoComplete="current-password" required />
      </label>
      <button className={styles.button} disabled={pending}>{pending ? "Entrando…" : "Iniciar sesión"}</button>
      <div className={styles.links}>
        <Link href="/recuperar">¿Olvidaste tu contraseña?</Link>
        <Link href="/registro">Crear cuenta</Link>
      </div>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, {});
  if (state.message) return <Feedback state={state} />;
  return (
    <form className={styles.form} action={action}>
      <Feedback state={state} />
      <label className={styles.label}>
        Nombre
        <input className={styles.input} name="name" autoComplete="name" required maxLength={120} defaultValue={state.name} />
      </label>
      <label className={styles.label}>
        Correo
        <input className={styles.input} name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      </label>
      <label className={styles.label}>
        Contraseña (mínimo 8 caracteres)
        <input className={styles.input} name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <label className={styles.check}>
        <input type="checkbox" name="terms" required /> Acepto los términos y la política de privacidad
      </label>
      <button className={styles.button} disabled={pending}>{pending ? "Creando cuenta…" : "Crear cuenta"}</button>
      <div className={styles.links}>
        <span>¿Ya tienes cuenta?</span>
        <Link href="/login">Inicia sesión</Link>
      </div>
    </form>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  return (
    <form className={styles.form} action={action}>
      <Feedback state={state} />
      <label className={styles.label}>
        Correo
        <input className={styles.input} name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      </label>
      <button className={styles.button} disabled={pending}>{pending ? "Enviando…" : "Enviar enlace"}</button>
      <div className={styles.links}>
        <Link href="/login">Volver a iniciar sesión</Link>
      </div>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, {});
  return (
    <form className={styles.form} action={action}>
      <Feedback state={state} />
      <label className={styles.label}>
        Nueva contraseña
        <input className={styles.input} name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <label className={styles.label}>
        Repite la contraseña
        <input className={styles.input} name="confirm" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <button className={styles.button} disabled={pending}>{pending ? "Guardando…" : "Guardar contraseña"}</button>
    </form>
  );
}
