import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getContractFormData } from "../../contract-data";
import { ContractForm } from "../../contract-form";

async function EditarContratoContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const { contract, workers, jobs } = await getContractFormData(id);

  return (
    <div>
      <header className="page-heading">
        <div><p className="eyebrow">Contratos</p><h1>Editar contrato</h1><p className="page-description">Actualiza las condiciones o reemplaza el documento asociado.</p></div>
        <Link className="button button-secondary" href={`/contratos/${id}`}>Volver a la ficha</Link>
      </header>
      {contract && <ContractForm contract={contract} jobs={jobs} workers={workers} />}
    </div>
  );
}

export default function EditarContratoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditarContratoContent params={params} />
    </Suspense>
  );
}
