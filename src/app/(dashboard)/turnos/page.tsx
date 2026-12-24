import { Suspense } from "react";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { ShiftPanel } from "./shift-panel";

async function TurnosContent() {
  await connection();
  const company = await getCurrentCompanyContext();
  if (!company) {
    return <section className="worker-card worker-company-required"><h1>Empresa no disponible</h1><p>Asigna una empresa activa para configurar turnos.</p></section>;
  }

  const supabase = await createClient();
  const { data: shifts, error } = await supabase
    .from("turnos")
    .select("*")
    .eq("empresa_id", company.empresa_id)
    .order("nombre", { ascending: true });
  if (error) throw error;

  return (
    <div>
      <header className="page-heading">
        <div><p className="eyebrow">Jornadas laborales</p><h1>Turnos</h1><p className="page-description">Define horarios disponibles para {company.razon_social}.</p></div>
      </header>
      <ShiftPanel shifts={shifts ?? []} />
    </div>
  );
}

export default function TurnosPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TurnosContent />
    </Suspense>
  );
}
