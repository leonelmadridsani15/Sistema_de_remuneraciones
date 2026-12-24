import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { finiquitoStatusLabels, terminationCauseLabels } from "@/lib/finiquitos/labels";
import { FiniquitoControls } from "./finiquito-controls";
import type { FiniquitoStatus, TerminationCause } from "@/types/database";

function money(value: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
}

async function FiniquitosContent() {
  await connection();
  const company = await getCurrentCompanyContext();
  if (!company) {
    return <section className="worker-card worker-company-required"><h1>Empresa no disponible</h1></section>;
  }

  const supabase = await createClient();
  const { data: finiquitos, error: finiquitosError } = await supabase
    .from("finiquitos")
    .select("id, trabajador_id, fecha_termino, causal_termino, total_finiquito, estado")
    .eq("empresa_id", company.empresa_id)
    .order("created_at", { ascending: false });
  if (finiquitosError) throw finiquitosError;

  const workerIds = [...new Set((finiquitos ?? []).map((item) => item.trabajador_id))];
  const workerById = new Map<string, { rut: string; nombre: string }>();
  if (workerIds.length) {
    const { data: workers, error } = await supabase
      .from("trabajadores")
      .select("id, rut, nombres, apellido_paterno, apellido_materno")
      .eq("empresa_id", company.empresa_id)
      .in("id", workerIds);
    if (error) throw error;
    for (const worker of workers ?? []) {
      workerById.set(worker.id, {
        rut: worker.rut,
        nombre: [
          worker.nombres,
          worker.apellido_paterno,
          worker.apellido_materno,
        ].filter(Boolean).join(" "),
      });
    }
  }

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Término de relación laboral</p>
          <h1>Finiquitos</h1>
          <p className="page-description">Cálculos y documentos de término para {company.razon_social}.</p>
        </div>
        <Link className="button button-primary" href="/finiquitos/nuevo">Nuevo finiquito</Link>
      </header>

      <section className="worker-card">
        <div className="worker-table-wrap">
          <table className="worker-table">
            <thead>
              <tr>
                <th>Trabajador</th>
                <th>RUT</th>
                <th>Causal</th>
                <th>Fecha de término</th>
                <th>Total a pagar</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {(finiquitos ?? []).map((item) => {
                const worker = workerById.get(item.trabajador_id);
                const state = item.estado as FiniquitoStatus;
                const cause = item.causal_termino as TerminationCause;
                return (
                  <tr key={item.id}>
                    <td className="worker-name-cell">{worker?.nombre || "Trabajador no disponible"}</td>
                    <td>{worker?.rut ?? "—"}</td>
                    <td>{terminationCauseLabels[cause]}</td>
                    <td>{item.fecha_termino}</td>
                    <td><strong>{money(Number(item.total_finiquito))}</strong></td>
                    <td><span className={`absence-status absence-status-${state}`}>{finiquitoStatusLabels[state]}</span></td>
                    <td>
                      <div className="worker-row-actions">
                        <Link href={`/finiquitos/${item.id}`}>Ver / imprimir</Link>
                        <FiniquitoControls estado={state} id={item.id} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!finiquitos?.length && (
                <tr><td className="worker-empty" colSpan={7}>Todavía no hay finiquitos registrados.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="worker-result-count">{finiquitos?.length ?? 0} finiquitos</p>
      </section>
    </div>
  );
}

export default function FiniquitosPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FiniquitosContent />
    </Suspense>
  );
}
