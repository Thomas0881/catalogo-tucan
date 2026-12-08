import { AuthCard } from "../AuthCard";
import { SignUpForm } from "../forms";

export default function SignUpPage() {
  return (
    <AuthCard title="Crea tu cuenta" subtitle="Empieza a crear catálogos interactivos.">
      <SignUpForm />
    </AuthCard>
  );
}
