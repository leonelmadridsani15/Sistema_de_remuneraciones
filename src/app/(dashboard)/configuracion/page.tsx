import { Suspense } from "react";
import { connection } from "next/server";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { CompanySettingsForm } from "./company-settings-form";

function SettingsSkeleton() {
  return (
    <div aria-label="Cargando configuración" className="company-settings-skeleton" role="status">
      <div className="company-settings-skeleton-heading" />
      {[0, 1, 2, 3].map((section) => (
        <div className="company-settings-skeleton-card" key={section}>
          <div className="company-settings-skeleton-title" />
          <div className="company-settings-skeleton-fields">
            <div />
            <div />
            <div />
            <div />
          </div>
        </div>
      ))}
    </div>
  );
}

async function CompanySettingsContent() {
  await connection();
  const company = await getCurrentCompanyContext();
  if (!company) {
    return (
      <section className="company-settings-unavailable">
        <p className="eyebrow">Configuración de empresa</p>
        <h1>Empresa no disponible</h1>
        <p>
          No se encontró una empresa activa asociada a tu perfil. Contacta al
          superadministrador para asignar la empresa antes de editar sus ajustes.
        </p>
      </section>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("empresas")
    .select(
      "razon_social, rut, giro, direccion, comuna, ciudad, telefono, email_rrhh, representante_legal_nombre, representante_legal_rut, mutual_seguridad, jornada_semanal_hrs, dia_pago_habitual, mostrar_logo_documentos",
    )
    .eq("id", company.empresa_id)
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    return (
      <section className="company-settings-unavailable">
        <p className="eyebrow">Configuración de empresa</p>
        <h1>Empresa no disponible</h1>
        <p>No tienes acceso a los ajustes de esta empresa.</p>
      </section>
    );
  }

  return (
    <div className="company-settings-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Ajustes</p>
          <h1>Configuración de empresa</h1>
          <p className="page-description">
            Administra los datos legales y parámetros de {data.razon_social}.
          </p>
        </div>
      </header>
      <CompanySettingsForm initial={data} />
    </div>
  );
}

export default function ConfiguracionPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <CompanySettingsContent />
    </Suspense>
  );
}
