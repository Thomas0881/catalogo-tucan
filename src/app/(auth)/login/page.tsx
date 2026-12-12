import { LoginForm } from "../forms";

const NOTICES: Record<string, string> = {
  enlace: "El enlace no es válido o ya expiró. Pide uno nuevo.",
  cancelado: "Cancelaste el acceso con Google.",
  oauth: "No se pudo entrar con Google. Inténtalo de nuevo.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const notice = typeof error === "string" ? NOTICES[error] : undefined;
  return <LoginForm next={typeof next === "string" ? next : undefined} notice={notice} />;
}
