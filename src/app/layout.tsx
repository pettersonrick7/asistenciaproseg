import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";

import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Asistencia",
    template: "%s · Asistencia",
  },
  description:
    "Registro de asistencia con geocerca, revisión de jornadas y correcciones auditables.",
  applicationName: "Asistencia",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f0f11",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          {children}
          <Toaster richColors closeButton position="top-right" theme="system" toastOptions={{ style: { background: "var(--card)", color: "var(--card-foreground)", border: "1px solid var(--border)" } }} />
        </ThemeProvider>
      </body>
    </html>
  );
}
