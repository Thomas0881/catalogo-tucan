import { AuthCard } from "../AuthCard";
import { NewPasswordForm } from "../forms";

export default function NewPasswordPage() {
  return (
    <AuthCard title="Nueva contraseña" subtitle="Elige una contraseña de al menos 8 caracteres.">
      <NewPasswordForm />
    </AuthCard>
  );
}
