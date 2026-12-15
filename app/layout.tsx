import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const heading = localFont({
  src: "../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-heading",
  display: "swap",
});

const sans = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "DentiBox | Insumos odontológicos en Bogotá", template: "%s | DentiBox" },
  description:
    "Depósito dental en Bogotá: pide insumos odontológicos en minutos con entrega en tu consultorio.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://dentibox.pages.dev"),
};

export const viewport: Viewport = {
  themeColor: "#12224D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={`${heading.variable} ${sans.variable} font-sans text-ink antialiased`}>{children}</body>
    </html>
  );
}
