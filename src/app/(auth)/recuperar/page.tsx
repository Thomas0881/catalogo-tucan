import { AuthCard } from "../AuthCard";
import { ResetForm } from "../forms";

export default function ResetPage() {
  return (
    <AuthCard title="Recupera tu contraseña" subtitle="Te enviaremos un enlace para crear una nueva.">
      <ResetForm />
    </AuthCard>
  );
}
