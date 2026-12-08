import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { createClient } from "@/lib/supabase/server";

// Placeholder: the pen.dev "Inicio · Escritorio" screen lands in HOT REQ-BEBC9A.
export default async function HomePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const { data: profile } = await supabase.from("profiles").select("name").single();

  return (
    <main style={{ padding: 48, display: "grid", gap: 24, maxWidth: 720 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Logo size="m" />
        <ThemeToggle />
      </div>
      <h1 style={{ fontFamily: "var(--font-brand)", fontSize: 40, letterSpacing: "-0.03em" }}>
        Hola, {profile?.name || data?.claims.email}.
      </h1>
      <p style={{ color: "var(--muted)" }}>Sesión iniciada como {data?.claims.email}. El Inicio con tus catálogos llega pronto.</p>
      <form action={signOut}>
        <button style={{ height: 40, padding: "0 18px", borderRadius: 999, border: "1px solid var(--border)", background: "var(--surface)", cursor: "pointer" }}>
          Cerrar sesión
        </button>
      </form>
    </main>
  );
}
