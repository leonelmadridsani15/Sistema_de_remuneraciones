import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { WorkerForm } from "../../worker-form";

export default async function EditarTrabajadorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, companyContext] = await Promise.all([
    params,
    getCurrentCompanyContext(),
  ]);
  if (!companyContext) redirect("/dashboard");

  const supabase = await createClient();
  const { data: worker, error } = await supabase
    .from("trabajadores")
    .select("*")
    .eq("id", id)
    .eq("empresa_id", companyContext.empresa_id)
    .maybeSingle();

  if (error) throw error;
  if (!worker) notFound();

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Trabajadores</p>
          <h1>Editar trabajador</h1>
          <p className="page-description">
            Actualiza los datos personales, previsionales y bancarios.
          </p>
        </div>
        <Link className="button button-secondary" href={`/dashboard/trabajadores/${worker.id}`}>
          Volver a la ficha
        </Link>
      </header>
      <WorkerForm initial={worker} />
    </div>
  );
}
