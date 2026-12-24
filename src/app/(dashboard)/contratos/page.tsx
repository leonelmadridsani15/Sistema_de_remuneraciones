import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { ContractControls } from "./contract-controls";

type SearchParams = {
  q?: string;
  estado?: string;
  tipo?: string;
};

function normalized(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-CL");
}

function contractTypeLabel(value: string) {
  return {
    indefinido: "Indefinido",
    plazo_fijo: "Plazo fijo",
    obra_faena: "Obra o faena",
    honorarios: "Honorarios",
  }[value] ?? value;
}

async function ContratosContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const [params, company] = await Promise.all([
    searchParams,
    getCurrentCompanyContext(),
  ]);
  if (!company) {
    return (
      <section className="worker-card worker-company-required">
        <h1>Empresa no disponible</h1>
        <p>Asigna una empresa activa para consultar sus contratos.</p>
      </section>
    );
  }

  const supabase = await createClient();
  const [{ data: contracts, error: contractsError }, { data: workers, error: workersError }, { data: jobs, error: jobsError }] =
    await Promise.all([
      supabase
        .from("contratos")
        .select("id, trabajador_id, cargo_id, tipo_contrato, fecha_inicio, fecha_termino, sueldo_base, estado, documento_nombre")
        .eq("empresa_id", company.empresa_id)
        .order("fecha_inicio", { ascending: false }),
      supabase
        .from("trabajadores")
        .select("id, rut, nombres, apellido_paterno, apellido_materno")
        .eq("empresa_id", company.empresa_id),
      supabase
        .from("cargos")
        .select("id, nombre")
        .eq("empresa_id", company.empresa_id),
    ]);

  if (contractsError) throw contractsError;
  if (workersError) throw workersError;
  if (jobsError) throw jobsError;

  const workerById = new Map((workers ?? []).map((worker) => [
    worker.id,
    {
      rut: worker.rut,
      name: [worker.nombres, worker.apellido_paterno, worker.apellido_materno]
        .filter(Boolean)
        .join(" "),
    },
  ]));
  const jobNames = new Map((jobs ?? []).map((job) => [job.id, job.nombre]));
  const query = normalized((params.q ?? "").trim().slice(0, 100));
  const filtered = (contracts ?? []).filter((contract) => {
    const worker = workerById.get(contract.trabajador_id);
    const matchesText =
      !query ||
      normalized(worker?.name ?? "").includes(query) ||
      normalized(worker?.rut ?? "").includes(query);
    const matchesStatus = !params.estado || contract.estado === params.estado;
    const matchesType = !params.tipo || contract.tipo_contrato === params.tipo;
    return matchesText && matchesStatus && matchesType;
  });

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Relaciones laborales</p>
          <h1>Contratos</h1>
          <p className="page-description">Gestiona contratos y documentos de {company.razon_social}.</p>
        </div>
        <Link className="button button-primary" href="/contratos/nuevo">Nuevo contrato</Link>
      </header>
      <section className="worker-card">
        <form className="worker-filters contract-filters" method="get">
          <label className="worker-filter-search">
            Buscar trabajador o RUT
            <input defaultValue={params.q ?? ""} name="q" placeholder="Nombre o RUT" type="search" />
          </label>
          <label>
            Estado
            <select defaultValue={params.estado ?? ""} name="estado">
              <option value="">Todos</option>
              <option value="vigente">Vigente</option>
              <option value="finalizado">Finalizado</option>
              <option value="anexo_pendiente">Anexo pendiente</option>
            </select>
          </label>
          <label>
            Tipo
            <select defaultValue={params.tipo ?? ""} name="tipo">
              <option value="">Todos</option>
              <option value="indefinido">Indefinido</option>
              <option value="plazo_fijo">Plazo fijo</option>
              <option value="obra_faena">Obra o faena</option>
              <option value="honorarios">Honorarios</option>
              <option value="honorarios">Honorarios</option>
            </select>
          </label>
          <div className="worker-filter-actions">
            <button className="button button-secondary" type="submit">Filtrar</button>
            <Link className="button button-quiet" href="/contratos">Limpiar</Link>
          </div>
        </form>
        <div className="worker-table-wrap">
          <table className="worker-table">
            <thead>
              <tr><th>Trabajador</th><th>RUT</th><th>Cargo</th><th>Tipo</th><th>Inicio</th><th>Término</th><th>Estado</th><th>Documento</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              {filtered.map((contract) => {
                const worker = workerById.get(contract.trabajador_id);
                return (
                  <tr key={contract.id}>
                    <td className="worker-name-cell">{worker?.name || "Trabajador no disponible"}</td>
                    <td>{worker?.rut ?? "—"}</td>
                    <td>{contract.cargo_id ? jobNames.get(contract.cargo_id) ?? "—" : "—"}</td>
                    <td>{contractTypeLabel(contract.tipo_contrato)}</td>
                    <td>{contract.fecha_inicio}</td>
                    <td>{contract.fecha_termino ?? "—"}</td>
                    <td><span className={`worker-status ${contract.estado === "vigente" ? "worker-status-active" : "worker-status-inactive"}`}>{contract.estado.replaceAll("_", " ")}</span></td>
                    <td>{contract.documento_nombre ?? "—"}</td>
                    <td>
                      <div className="worker-row-actions">
                        <Link href={`/contratos/${contract.id}`}>Ver</Link>
                        <Link href={`/contratos/${contract.id}/editar`}>Editar</Link>
                        <ContractControls id={contract.id} active={contract.estado !== "finalizado"} hasDocument={Boolean(contract.documento_nombre)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && <tr><td className="worker-empty" colSpan={9}>No hay contratos para los filtros seleccionados.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="worker-result-count">{filtered.length} contratos</p>
      </section>
    </div>
  );
}

export default function ContratosPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ContratosContent searchParams={searchParams} />
    </Suspense>
  );
}
