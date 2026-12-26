import type { Metadata, Viewport } from "next";
import "./globals.css";

const nombre = process.env.NEXT_PUBLIC_APP_NAME || "Control Financiero";

export const metadata: Metadata = {
  title: nombre,
  description: "Compras, créditos y gastos del negocio",
  robots: { index: false, follow: false },
  icons: { icon: "/icono-192.png", apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: nombre, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#edf0f3" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PY" className="antialiased">
      <body>{children}</body>
    </html>
  );
}
