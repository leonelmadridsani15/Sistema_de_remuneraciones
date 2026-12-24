import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { FiniquitoForm } from "../finiquito-form";
import { loadFiniquitoCandidates } from "@/lib/finiquitos/server-data";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";

function currentChileDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function NewFiniquitoContent() {
  await connection();
  const today = currentChileDate();
  const company = await getCurrentCompanyContext();
  if (!company) {
    return <section className="worker-card worker-company-required"><h1>Empresa no disponible</h1></section>;
  }

  const candidates = await loadFiniquitoCandidates(company.empresa_id, today);
  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Término de relación laboral</p>
          <h1>Nuevo finiquito</h1>
          <p className="page-description">
            Simula los montos antes de guardar el documento como borrador para {company.razon_social}.
          </p>
        </div>
        <Link className="button button-secondary" href="/finiquitos">Volver a finiquitos</Link>
      </header>
      <FiniquitoForm candidates={candidates} currentDate={today} />
    </div>
  );
}

export default function NewFiniquitoPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewFiniquitoContent />
    </Suspense>
  );
}
