import { Suspense } from "react";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { requireRole } from "@/lib/permissions/auth";
import { getActiveCompanies } from "@/lib/permissions/company-context";
import { AdminAccountForm } from "./admin-account-form";

async function AdministradoresContent() {
  await connection();
  const profile = await requireRole(["superadmin"]);
  const result = await getActiveCompanies(profile);

  if (!result.available) {
    return (
      <div>
        <header className="page-heading">
          <div>
            <p className="eyebrow">Acceso y permisos</p>
            <h1>Administradores</h1>
            <p className="page-description">
              Crea cuentas de administración y asígnalas a una empresa activa.
            </p>
          </div>
        </header>
        <section className="worker-card worker-company-required">
          <h2>Falta configurar el acceso administrativo de Supabase</h2>
          <p>
            Para consultar todas las empresas y crear cuentas de administrador,
            configura <code>SUPABASE_SERVICE_ROLE_KEY</code> en el entorno del
            servidor. No uses el prefijo <code>NEXT_PUBLIC_</code> para esta clave.
            Reinicia el servidor después de configurarla.
          </p>
        </section>
      </div>
    );
  }

  const { companies } = result;
  const profileCompanyIsActive = companies.some(
    (company) => company.id === profile.empresa_id,
  );
  const defaultCompanyId = profileCompanyIsActive
    ? profile.empresa_id!
    : companies.length === 1
      ? companies[0].id
      : "";

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Acceso y permisos</p>
          <h1>Administradores</h1>
          <p className="page-description">
            Crea cuentas de administración y asígnalas a una empresa activa.
          </p>
        </div>
      </header>
      {companies.length > 0 ? (
        <AdminAccountForm
          companies={companies}
          defaultCompanyId={defaultCompanyId}
        />
      ) : (
        <section className="worker-card worker-company-required">
          <h2>No hay empresas activas</h2>
          <p>Crea o activa una empresa antes de registrar cuentas de administrador.</p>
        </section>
      )}
    </div>
  );
}

export default function AdministradoresPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdministradoresContent />
    </Suspense>
  );
}
