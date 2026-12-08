"use client";

import { ArrowRight, Mail, User } from "lucide-react";
import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import { GoogleIcon } from "@/components/brand/GoogleIcon";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Divider } from "@/components/ui/Divider";
import { PasswordField } from "@/components/ui/PasswordField";
import { TextField } from "@/components/ui/TextField";
import { cx } from "@/lib/cx";
import { requestPasswordReset, signIn, signInWithGoogle, signUp, updatePassword, type AuthState } from "./actions";
import styles from "./_components/form.module.css";

const arrow = <ArrowRight size={16} />;

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className={styles.heading}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.subtitle}>{subtitle}</p>
    </header>
  );
}

function Feedback({ state }: { state: AuthState }) {
  if (state.error) return <Alert tone="error">{state.error}</Alert>;
  if (state.message) return <Alert tone="success">{state.message}</Alert>;
  return null;
}

function Footer({ text, href, link }: { text: string; href: string; link: string }) {
  return (
    <p className={styles.footer}>
      {text}
      <Link href={href} className={styles.link}>{link}</Link>
    </p>
  );
}

// "o continúa con" + Google. Its own form, since forms cannot nest.
function SocialLogin({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signInWithGoogle, {});
  return (
    <>
      <Divider label="o continúa con" />
      <form action={action} className={styles.fields}>
        <input type="hidden" name="next" value={next ?? ""} />
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <Button type="submit" variant="secondary" size="sm" fullWidth loading={pending} iconLeft={<GoogleIcon />}>
          Google
        </Button>
      </form>
    </>
  );
}

function Form({ action, children }: { action: (form: FormData) => void; children: ReactNode }) {
  return (
    <form action={action} className={styles.form}>
      {children}
    </form>
  );
}

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(signIn, { error: notice });
  return (
    <>
      <Form action={action}>
        <Heading title="Bienvenido de vuelta" subtitle="Entra para seguir editando tus catálogos." />
        <Feedback state={state} />
        <input type="hidden" name="next" value={next ?? ""} />
        <div className={styles.fields}>
          <TextField label="Correo electrónico" name="email" type="email" autoComplete="email" required icon={<Mail size={16} />} defaultValue={state.email} placeholder="tu@correo.com" />
          <PasswordField label="Contraseña" name="password" autoComplete="current-password" required minLength={1} />
        </div>
        <div className={cx(styles.extras, styles.end)}>
          <Link href="/recuperar" className={styles.link}>¿Olvidaste tu contraseña?</Link>
        </div>
        <Button type="submit" fullWidth loading={pending} iconRight={arrow}>Iniciar sesión</Button>
      </Form>
      <SocialLogin next={next} />
      <Footer text="¿No tienes cuenta?" href="/registro" link="Crea una gratis" />
    </>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, {});
  if (state.message) {
    return (
      <div className={styles.form}>
        <Heading title="Revisa tu correo" subtitle="Te falta un paso para activar tu cuenta." />
        <Feedback state={state} />
        <Footer text="¿Ya la activaste?" href="/login" link="Inicia sesión" />
      </div>
    );
  }
  return (
    <>
      <Form action={action}>
        <Heading title="Crea tu cuenta" subtitle="Empieza a armar catálogos interactivos en minutos." />
        <Feedback state={state} />
        <div className={styles.fields}>
          <TextField label="Nombre" name="name" autoComplete="name" required maxLength={120} icon={<User size={16} />} defaultValue={state.name} placeholder="Tu nombre" />
          <TextField label="Correo electrónico" name="email" type="email" autoComplete="email" required icon={<Mail size={16} />} defaultValue={state.email} placeholder="tu@correo.com" />
          <PasswordField label="Contraseña" name="password" autoComplete="new-password" required showStrength />
        </div>
        <Checkbox name="terms" required label="Acepto los términos y la privacidad" />
        <Button type="submit" fullWidth loading={pending} iconRight={arrow}>Crear cuenta</Button>
      </Form>
      <SocialLogin />
      <Footer text="¿Ya tienes cuenta?" href="/login" link="Inicia sesión" />
    </>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  return (
    <>
      <Form action={action}>
        <Heading title="Recupera tu contraseña" subtitle="Te enviaremos un enlace para crear una nueva." />
        <Feedback state={state} />
        <TextField label="Correo electrónico" name="email" type="email" autoComplete="email" required icon={<Mail size={16} />} defaultValue={state.email} placeholder="tu@correo.com" />
        <Button type="submit" fullWidth loading={pending} iconRight={arrow}>Enviar enlace</Button>
      </Form>
      <Footer text="¿La recordaste?" href="/login" link="Vuelve a iniciar sesión" />
    </>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, {});
  return (
    <Form action={action}>
      <Heading title="Nueva contraseña" subtitle="Elige una contraseña de al menos 8 caracteres." />
      <Feedback state={state} />
      <div className={styles.fields}>
        <PasswordField label="Nueva contraseña" name="password" autoComplete="new-password" required showStrength />
        <PasswordField label="Repite la contraseña" name="confirm" autoComplete="new-password" required />
      </div>
      <Button type="submit" fullWidth loading={pending} iconRight={arrow}>Guardar contraseña</Button>
    </Form>
  );
}
