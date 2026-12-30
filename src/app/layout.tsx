import type { Metadata, Viewport } from "next";

import { ServiceWorkerRegister } from "@/components/sw-register";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Asistencia", template: "%s · Asistencia" },
  description: "Registro de asistencia de guardias con PIN y GPS por punto de trabajo.",
  applicationName: "Asistencia",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Asistencia", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111827",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('asistencia-theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}})()",
          }}
        />
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
