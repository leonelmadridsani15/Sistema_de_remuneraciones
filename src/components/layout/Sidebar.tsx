import Link from "next/link";
import { FStackLogo } from "@/components/brand/FStackLogo";
import type { CurrentUserProfile } from "@/lib/permissions/auth";
import type { CurrentCompanyContext } from "@/lib/permissions/company-context";
import { SidebarNavigation, type SidebarSection } from "./SidebarNavigation";
import { UserProfile } from "./UserProfile";

const commonSections: SidebarSection[] = [
  {
    label: "General",
    items: [{ label: "Dashboard", href: "/dashboard", icon: "PA" }],
  },
  {
    label: "Personas",
    items: [
      { label: "Trabajadores", href: "/dashboard/trabajadores", icon: "TR" },
      { label: "Departamentos", href: "/departamentos", icon: "DE" },
      { label: "Cargos", href: "/cargos", icon: "CA" },
      { label: "Contratos", href: "/contratos", icon: "CO" },
    ],
  },
  {
    label: "Gestión",
    items: [
      { label: "Asistencia", href: "/asistencia", icon: "AS" },
      { label: "Turnos", href: "/turnos", icon: "TU" },
      { label: "Vacaciones y ausencias", href: "/vacaciones", icon: "VA" },
      { label: "Remuneraciones", href: "/remuneraciones", icon: "RE" },
      { label: "Liquidaciones", href: "/liquidaciones", icon: "LI" },
      { label: "Finiquitos", href: "/finiquitos", icon: "FI" },
    ],
  },
  {
    label: "Administración",
    items: [
      { label: "Reportes de nómina", href: "/reportes", icon: "RN" },
      { label: "Configuración", href: "/configuracion", icon: "CF" },
    ],
  },
  {
    label: "Cuenta",
    items: [{ label: "Mi Perfil", href: "/perfil", icon: "MP" }],
  },
];

export function Sidebar({
  profile,
  companyContext,
}: {
  profile: CurrentUserProfile;
  companyContext: CurrentCompanyContext | null;
}) {
  const sections =
    profile.rol === "superadmin"
      ? commonSections.map((section) =>
          section.label === "Administración"
            ? {
                ...section,
                items: [
                  ...section.items,
                  { label: "Administradores", href: "/dashboard/administradores", icon: "AD" },
                ],
              }
            : section,
        )
      : commonSections;

  return (
    <aside className="sidebar">
      <Link aria-label="F-STACK, inicio" className="brand" href="/dashboard">
        <FStackLogo variant="sidebar" />
      </Link>

      <SidebarNavigation
        companyName={companyContext?.razon_social ?? null}
        sections={sections}
      />

      <div className="sidebar-footer">
        <UserProfile companyName={companyContext?.razon_social} profile={profile} />
      </div>
    </aside>
  );
}
