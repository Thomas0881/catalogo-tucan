import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tucan Edit",
  description: "Catálogos web editables",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
