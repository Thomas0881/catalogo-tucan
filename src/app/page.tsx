import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

// Placeholder until the new screens land (HOT milestone F3).
export default function Home() {
  return (
    <main style={{ padding: 48, display: "grid", gap: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Logo size="s" />
        <Logo size="m" />
        <Logo size="l" />
        <ThemeToggle />
      </div>
      <h1 style={{ fontFamily: "var(--font-brand)", fontSize: 48, letterSpacing: "-0.03em" }}>Tucan Edit</h1>
      <p style={{ color: "var(--muted)" }}>Migración a Next.js en curso. El catálogo anterior está en legacy/.</p>
    </main>
  );
}
