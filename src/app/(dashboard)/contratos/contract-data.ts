import { notFound, redirect } from "next/navigation";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";

export async function getContractFormData(contractId?: string) {
  const company = await getCurrentCompanyContext();
  if (!company) redirect("/dashboard");
  const supabase = await createClient();

  const [{ data: workers, error: workersError }, { data: jobs, error: jobsError }] =
    await Promise.all([
      supabase
        .from("trabajadores")
        .select("id, rut, nombres, apellido_paterno, apellido_materno")
        .eq("empresa_id", company.empresa_id)
        .eq("activo", true)
        .order("apellido_paterno", { ascending: true }),
      supabase
        .from("cargos")
        .select("id, nombre")
        .eq("empresa_id", company.empresa_id)
        .order("nombre", { ascending: true }),
    ]);
  if (workersError) throw workersError;
  if (jobsError) throw jobsError;

  let contract = undefined;
  if (contractId) {
    const { data, error } = await supabase
      .from("contratos")
      .select("*")
      .eq("id", contractId)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle();
    if (error) throw error;
    if (!data) notFound();
    contract = data;
  }

  const workerOptions = (workers ?? []).map((worker) => ({
    id: worker.id,
    label: `${[worker.nombres, worker.apellido_paterno, worker.apellido_materno]
      .filter(Boolean)
      .join(" ")} · ${worker.rut}`,
  }));
  if (contract && !workerOptions.some((worker) => worker.id === contract?.trabajador_id)) {
    const { data: existingWorker, error } = await supabase
      .from("trabajadores")
      .select("id, rut, nombres, apellido_paterno, apellido_materno")
      .eq("id", contract.trabajador_id)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle();
    if (error) throw error;
    if (existingWorker) {
      workerOptions.push({
        id: existingWorker.id,
        label: `${[existingWorker.nombres, existingWorker.apellido_paterno, existingWorker.apellido_materno]
          .filter(Boolean)
          .join(" ")} · ${existingWorker.rut} (inactivo)`,
      });
    }
  }

  return { company, contract, workers: workerOptions, jobs: jobs ?? [] };
}
