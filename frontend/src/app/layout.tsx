import type { Metadata } from "next";
import "./globals.css";
import Despertando from "@/components/Despertando";

export const metadata: Metadata = {
  title: "Scout",
  description: "Conecta estudiantes con empleadores.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        {children}
        <Despertando />
      </body>
    </html>
  );
}