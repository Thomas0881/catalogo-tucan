import { AuthCard } from "../AuthCard";
import { LoginForm } from "../forms";

const NOTICES: Record<string, string> = {
  enlace: "El enlace no es válido o ya expiró. Pide uno nuevo.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const notice = typeof error === "string" ? NOTICES[error] : undefined;
  return (
    <AuthCard title="Inicia sesión" subtitle="Edita, enlaza y publica tus catálogos.">
      <LoginForm next={typeof next === "string" ? next : undefined} notice={notice} />
    </AuthCard>
  );
}
