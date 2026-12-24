import type { Metadata } from "next";
import { UserPreferencesProvider } from "@/components/preferences/UserPreferencesProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Sistema de remuneraciones",
    template: "%s | Sistema de remuneraciones",
  },
  description:
    "Plataforma para organizar la gestión de personas y remuneraciones.",
};

const preferenceBootstrap = `(function(){try{var root=document.documentElement;var theme=localStorage.getItem("fstack-theme")||"system";root.classList.toggle("dark",theme==="dark"||(theme==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches));root.classList.toggle("compact-tables",localStorage.getItem("fstack-table-density")==="compact");root.classList.toggle("sidebar-collapsed",localStorage.getItem("fstack-sidebar-collapsed")==="true")}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferenceBootstrap }} />
      </head>
      <body>
        <UserPreferencesProvider>{children}</UserPreferencesProvider>
      </body>
    </html>
  );
}
