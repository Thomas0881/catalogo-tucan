import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { LiquidBackground } from "@/components/backgrounds/LiquidBackground";
import { ButtonLink } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { getCatalog, RepoError } from "@/lib/catalog/repo";
import { createClient } from "@/lib/supabase/server";

// Placeholder until the editor (HOT REQ-6DB429, F4) lands: proves the catalog
// opens and RLS lets only its owner in.
export default async function EditorPage({ params }: PageProps<"/editor/[id]">) {
  const { id } = await params;
  const catalog = await getCatalog(await createClient(), id).catch((error) => {
    if (error instanceof RepoError && error.code === "not_found") notFound();
    throw error;
  });
  const pages = catalog.data.sections.reduce((sum, s) => sum + s.pages.length, 0);

  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <LiquidBackground veil={0.55} />
      <GlassPanel strength="panel" radius={28} style={{ maxWidth: 420, padding: 28, display: "grid", gap: 12, textAlign: "center" }}>
        <h1 style={{ fontSize: 22, letterSpacing: "-0.5px" }}>{catalog.title}</h1>
        <p style={{ color: "var(--muted)", fontSize: 13 }}>
          {catalog.data.sections.length} secciones · {pages} páginas. El editor llega en la siguiente fase.
        </p>
        <ButtonLink href="/inicio" size="sm" variant="secondary" iconLeft={<ArrowLeft size={15} />}>
          Volver a Inicio
        </ButtonLink>
      </GlassPanel>
    </main>
  );
}
