import { Suspense } from "react";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getInitials } from "@/components/layout/UserProfile";
import { logout } from "@/modules/auth/actions";
import { requireRole } from "@/lib/permissions/auth";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { ProfileNameForm, ProfilePasswordForm, ProfilePreferences } from "./profile-forms";

function roleLabel(role: string) {
  if (role === "superadmin") return "Superadmin";
  if (role === "admin") return "Admin";
  if (role === "trabajador") return "Trabajador";
  return role;
}

async function PerfilContent() {
  await connection();
  const profile = await requireRole(["admin", "superadmin"]);
  const company = await getCurrentCompanyContext(profile);

  return (
    <div className="profile-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Cuenta personal</p>
          <h1>Mi perfil</h1>
          <p className="page-description">
            Administra tus datos personales, seguridad y preferencias.
          </p>
        </div>
      </header>

      <section aria-labelledby="profile-details-heading" className="profile-card">
        <div className="profile-card-heading">
          <div className="profile-avatar" aria-hidden="true">
            {getInitials(profile.nombre_completo)}
          </div>
          <div>
            <h2 id="profile-details-heading">Mis datos</h2>
            <p>Información asociada a tu cuenta en F-STACK RR. HH.</p>
          </div>
          <span className={`profile-role-badge profile-role-${profile.rol}`}>
            {roleLabel(profile.rol)}
          </span>
        </div>
        <div className="profile-details-grid">
          <ProfileNameForm initialName={profile.nombre_completo} />
          <label className="worker-field" htmlFor="profile-email">
            Correo electrónico
            <input
              autoComplete="email"
              id="profile-email"
              readOnly
              type="email"
              value={profile.email}
            />
            <small className="profile-field-hint">El correo se administra desde tu cuenta de acceso.</small>
          </label>
          <div className="profile-company-field">
            <span>Empresa vinculada</span>
            <strong>{company?.razon_social ?? "Sin empresa asignada"}</strong>
          </div>
        </div>
      </section>

      <div className="profile-settings-grid">
        <section aria-labelledby="profile-security-heading" className="profile-card">
          <div className="profile-section-heading">
            <h2 id="profile-security-heading">Seguridad</h2>
            <p>Cambia la contraseña de tu cuenta.</p>
          </div>
          <ProfilePasswordForm />
        </section>

        <section aria-labelledby="profile-preferences-heading" className="profile-card">
          <div className="profile-section-heading">
            <h2 id="profile-preferences-heading">Apariencia y preferencias</h2>
            <p>Estas opciones se guardan en este navegador.</p>
          </div>
          <ProfilePreferences />
        </section>
      </div>

      <section aria-labelledby="profile-session-heading" className="profile-card profile-session-card">
        <div>
          <h2 id="profile-session-heading">Sesión</h2>
          <p>Cierra tu sesión en este dispositivo.</p>
        </div>
        <form action={logout}>
          <button className="button button-danger" type="submit">Cerrar sesión</button>
        </form>
      </section>
    </div>
  );
}

export default function PerfilPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PerfilContent />
    </Suspense>
  );
}
