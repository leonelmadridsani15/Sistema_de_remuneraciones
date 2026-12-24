import { Suspense } from "react";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { ManagementPanel } from "./management-panel";

async function DepartamentosContent() {
  await connection();
  const company = await getCurrentCompanyContext();
  if (!company) {
    return (
      <section className="worker-card worker-company-required">
        <h1>Empresa no disponible</h1>
        <p>Asigna una empresa activa para gestionar departamentos y cargos.</p>
      </section>
    );
  }

  const supabase = await createClient();
  const [departmentResult, jobResult] = await Promise.all([
    supabase
      .from("departamentos")
      .select("id, nombre, descripcion")
      .eq("empresa_id", company.empresa_id)
      .order("nombre", { ascending: true }),
    supabase
      .from("cargos")
      .select("id, nombre, departamento_id")
      .eq("empresa_id", company.empresa_id)
      .order("nombre", { ascending: true }),
  ]);
  if (departmentResult.error) throw departmentResult.error;
  if (jobResult.error) throw jobResult.error;

  const departmentNames = new Map(
    (departmentResult.data ?? []).map((department) => [department.id, department.nombre]),
  );
  const jobs = (jobResult.data ?? []).map((job) => ({
    ...job,
    departamentoNombre: job.departamento_id
      ? departmentNames.get(job.departamento_id) ?? "Departamento no disponible"
      : "Sin departamento",
  }));

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Estructura organizacional</p>
          <h1>Departamentos y cargos</h1>
          <p className="page-description">
            Organiza las áreas de {company.razon_social} y los cargos asociados.
          </p>
        </div>
      </header>
      <ManagementPanel departments={departmentResult.data ?? []} jobs={jobs} />
    </div>
  );
}

export default function DepartamentosPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DepartamentosContent />
    </Suspense>
  );
}
