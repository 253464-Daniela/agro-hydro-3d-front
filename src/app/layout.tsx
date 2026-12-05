import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgroHydro 3D — Análisis de Escurrimiento Superficial",
  description:
    "Plataforma web geoespacial e hidrológica para modelado topográfico 3D y análisis de escurrimiento en parcelas agrícolas.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
