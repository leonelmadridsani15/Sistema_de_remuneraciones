import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getContractFormData } from "../contract-data";
import { ContractForm } from "../contract-form";

async function NuevoContratoContent() {
  await connection();
  const { company, workers, jobs } = await getContractFormData();

  return (
    <div>
      <header className="page-heading">
        <div><p className="eyebrow">Contratos</p><h1>Nuevo contrato</h1><p className="page-description">Registra las condiciones de trabajo de una persona.</p></div>
        <Link className="button button-secondary" href="/contratos">Volver a contratos</Link>
      </header>
      <p className="worker-no-contract">Empresa: {company.razon_social}</p>
      <ContractForm jobs={jobs} workers={workers} />
    </div>
  );
}

export default function NuevoContratoPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NuevoContratoContent />
    </Suspense>
  );
}
