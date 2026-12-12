import { BookX } from "lucide-react";
import { LiquidBackground } from "@/components/backgrounds/LiquidBackground";
import { BrandMark } from "@/components/brand/BrandMark";
import { ButtonLink } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import styles from "./_components/viewer.module.css";

export default function CatalogNotFound() {
  return (
    <main className={styles.message}>
      <LiquidBackground veil={0.55} />
      <GlassPanel strength="panel" radius={28} className={styles.messageCard}>
        <BrandMark size="s" />
        <BookX size={28} className={styles.messageIcon} />
        <h1>Catálogo no disponible</h1>
        <p>El enlace no existe o su autor dejó de publicarlo.</p>
        <ButtonLink href="/" size="sm" variant="secondary">
          Ir a Tucan Edit
        </ButtonLink>
      </GlassPanel>
    </main>
  );
}
