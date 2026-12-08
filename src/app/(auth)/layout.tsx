import { LiquidBackground } from "@/components/backgrounds/LiquidBackground";
import { FloatingCard } from "@/components/decor/FloatingCard";
import { AuthCard } from "./_components/AuthCard";
import { AuthHero } from "./_components/AuthHero";
import styles from "./_components/shell.module.css";

// Shared by /login, /registro, /recuperar and /nueva-clave. Positions follow
// the 1440×900 pen.dev frame. Photos: Valeriia Miller and majed swan (Unsplash).
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <LiquidBackground />
      <main className={styles.frame}>
        <div className={styles.floats}>
          <FloatingCard src="/auth/float-a.jpg" width={150} height={196} rotate={8} position={{ left: "44.4%", top: "10%" }} />
          <FloatingCard src="/auth/float-b.jpg" width={130} height={170} rotate={-10} position={{ left: "50%", top: "71%" }} />
        </div>
        <AuthHero />
        <div className={styles.cardColumn}>
          <AuthCard>{children}</AuthCard>
        </div>
        <footer className={styles.legal}>
          <span>© {new Date().getFullYear()} TUCAN | EDIT</span>
          <span>Privacidad</span>
          <span>Términos</span>
        </footer>
      </main>
    </div>
  );
}
