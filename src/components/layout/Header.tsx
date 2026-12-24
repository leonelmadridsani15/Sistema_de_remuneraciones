"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { FStackLogo } from "@/components/brand/FStackLogo";
import type { CurrentUserProfile } from "@/lib/permissions/auth";
import { useMobileNavigation } from "./MobileNavigationProvider";
import { getInitials } from "./UserProfile";

export function Header({
  profile,
  companyName,
}: {
  profile: CurrentUserProfile;
  companyName?: string;
}) {
  const { openMenu } = useMobileNavigation();
  const roleLabel = profile.rol === "superadmin" ? "Superadmin" : "Admin";
  const workspaceName = companyName ?? "Empresa no asignada";

  return (
    <header className="topbar">
      <button
        aria-label="Abrir menú de navegación"
        className="mobile-menu-button"
        onClick={openMenu}
        type="button"
      >
        <Menu aria-hidden="true" size={22} strokeWidth={2} />
      </button>
      <span className="breadcrumb">
        <span className="breadcrumb-company">{workspaceName}</span>
        <span aria-hidden="true" className="breadcrumb-separator">/</span>
        <span className="header-mobile-brand">
          <FStackLogo variant="sidebar" />
        </span>
      </span>
      <div className="topbar-actions">
        <Link
          aria-label={`Mi perfil: ${profile.nombre_completo}, ${roleLabel}`}
          className="topbar-profile-link"
          href="/perfil"
        >
          <span aria-hidden="true" className="avatar">
            {getInitials(profile.nombre_completo)}
          </span>
          <span className="user-menu-trigger-copy">
            <span className="profile-name">{profile.nombre_completo}</span>
            <span className="profile-role">{roleLabel}</span>
          </span>
        </Link>
      </div>
    </header>
  );
}
