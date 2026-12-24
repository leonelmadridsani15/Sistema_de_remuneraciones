"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMobileNavigation } from "./MobileNavigationProvider";

export type SidebarItem = {
  label: string;
  href: string;
  icon: string;
};

export type SidebarSection = {
  label: string;
  items: SidebarItem[];
};

function normalizeDashboardPath(path: string) {
  const normalized = path.replace(/^\/dashboard(?=\/|$)/, "");
  return normalized || "/";
}

export function SidebarNavigation({
  sections,
  companyName,
}: {
  sections: SidebarSection[];
  companyName: string | null;
}) {
  const pathname = usePathname() ?? "/";
  const currentPath = normalizeDashboardPath(pathname);
  const { closeMenu } = useMobileNavigation();

  return (
    <nav aria-label="Navegación principal">
      <div className="company-context-label">
        <span>Empresa</span>
        <strong>{companyName ?? "Sin empresa asignada"}</strong>
      </div>
      {sections.map((group) => (
        <div key={group.label}>
          <p className="nav-label">{group.label}</p>
          <div className="nav-list">
            {group.items.map((item) => {
              const itemPath = normalizeDashboardPath(item.href);
              const isActive = itemPath === "/"
                ? currentPath === "/"
                : currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  aria-label={item.label}
                  className={`nav-link${isActive ? " nav-link-active" : ""}`}
                  href={item.href}
                  key={item.href}
                  onClick={closeMenu}
                  title={item.label}
                >
                  <span aria-hidden="true" className="nav-icon">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
