import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { normalizeRutForSearch } from "@/lib/utils/rut";
import { WorkerStatusButton } from "./worker-status-button";

type SearchParams = {
  q?: string;
  estado?: string;
  afp?: string;
  salud?: string;
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-CL");
}

function displayAfp(afp: string | null) {
  return afp === "Provida" ? "ProVida" : afp ?? "—";
}

async function TrabajadoresContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const [params, companyContext] = await Promise.all([
    searchParams,
    getCurrentCompanyContext(),
  ]);
  if (!companyContext) {
    return (
      <section className="worker-card worker-company-required">
        <h1>Selecciona una empresa</h1>
        <p>Elige una empresa activa en el menú lateral para ver y administrar sus trabajadores.</p>
      </section>
    );
  }
  const companyId = companyContext.empresa_id;

  const supabase = await createClient();
  const { data: workers, error: workersError } = await supabase
    .from("trabajadores")
    .select(
      "id, rut, nombres, apellido_paterno, apellido_materno, afp, sistema_salud, isapre_nombre, activo",
    )
    .eq("empresa_id", companyId)
    .order("apellido_paterno", { ascending: true });

  if (workersError) throw workersError;

  const query = (params.q ?? "").trim().slice(0, 100);
  const normalizedQuery = normalizeText(query);
  const normalizedRutQuery = normalizeRutForSearch(query);
  let filteredWorkers = workers ?? [];

  if (query) {
    filteredWorkers = filteredWorkers.filter((worker) => {
      const fullName = normalizeText(
        [worker.nombres, worker.apellido_paterno, worker.apellido_materno]
          .filter(Boolean)
          .join(" "),
      );
      return (
        fullName.includes(normalizedQuery) ||
        (normalizedRutQuery.length > 0 &&
          normalizeRutForSearch(worker.rut).includes(normalizedRutQuery))
      );
    });
  }

  if (params.estado === "activos") {
    filteredWorkers = filteredWorkers.filter((worker) => worker.activo);
  } else if (params.estado === "inactivos") {
    filteredWorkers = filteredWorkers.filter((worker) => !worker.activo);
  }

  if (params.afp === "sin_afp") {
    filteredWorkers = filteredWorkers.filter((worker) => !worker.afp);
  } else if (params.afp) {
    filteredWorkers = filteredWorkers.filter((worker) => worker.afp === params.afp);
  }

  if (params.salud === "sin_sistema") {
    filteredWorkers = filteredWorkers.filter((worker) => !worker.sistema_salud);
  } else if (params.salud) {
    filteredWorkers = filteredWorkers.filter(
      (worker) => worker.sistema_salud === params.salud,
    );
  }

  const workerIds = filteredWorkers.map((worker) => worker.id);
  const contractByWorker = new Map<string, string>();

  if (workerIds.length > 0) {
    const [contractsResult, cargosResult] = await Promise.all([
      supabase
        .from("contratos")
        .select("trabajador_id, cargo_id, fecha_inicio")
        .eq("empresa_id", companyId)
        .eq("estado", "vigente")
        .in("trabajador_id", workerIds)
        .order("fecha_inicio", { ascending: false }),
      supabase
        .from("cargos")
        .select("id, nombre")
        .eq("empresa_id", companyId),
    ]);

    if (contractsResult.error) throw contractsResult.error;
    if (cargosResult.error) throw cargosResult.error;

    const cargoNames = new Map(
      (cargosResult.data ?? []).map((cargo) => [cargo.id, cargo.nombre]),
    );

    for (const contract of contractsResult.data ?? []) {
      if (!contractByWorker.has(contract.trabajador_id)) {
        contractByWorker.set(
          contract.trabajador_id,
          contract.cargo_id ? cargoNames.get(contract.cargo_id) ?? "—" : "—",
        );
      }
    }
  }

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Gestión de personas</p>
          <h1>Trabajadores</h1>
          <p className="page-description">
            Consulta y administra la información de las personas de tu organización.
          </p>
        </div>
        <Link className="button button-primary" href="/dashboard/trabajadores/nuevo">
          Nuevo trabajador
        </Link>
      </header>

      <section className="worker-card" aria-label="Listado de trabajadores">
        <form className="worker-filters" method="get">
          <label className="worker-filter-search">
            Buscar por nombre o RUT
            <input
              defaultValue={query}
              name="q"
              placeholder="Ej. María Soto o 12.345.678-5"
              type="search"
            />
          </label>
          <label>
            Estado
            <select defaultValue={params.estado ?? ""} name="estado">
              <option value="">Todos</option>
              <option value="activos">Activos</option>
              <option value="inactivos">Inactivos</option>
            </select>
          </label>
          <label>
            AFP
            <select defaultValue={params.afp ?? ""} name="afp">
              <option value="">Todas</option>
              <option value="Capital">Capital</option>
              <option value="Cuprum">Cuprum</option>
              <option value="Habitat">Habitat</option>
              <option value="Modelo">Modelo</option>
              <option value="PlanVital">PlanVital</option>
              <option value="ProVida">ProVida</option>
              <option value="Uno">Uno</option>
              <option value="sin_afp">Sin AFP</option>
            </select>
          </label>
          <label>
            Salud
            <select defaultValue={params.salud ?? ""} name="salud">
              <option value="">Todas</option>
              <option value="Fonasa">Fonasa</option>
              <option value="Isapre">Isapre</option>
              <option value="sin_sistema">Sin sistema</option>
            </select>
          </label>
          <div className="worker-filter-actions">
            <button className="button button-secondary" type="submit">
              Filtrar
            </button>
            <Link className="button button-quiet" href="/dashboard/trabajadores">
              Limpiar
            </Link>
          </div>
        </form>

        <div className="worker-table-wrap">
          <table className="worker-table">
            <thead>
              <tr>
                <th>Trabajador</th>
                <th>RUT</th>
                <th>Cargo actual</th>
                <th>AFP</th>
                <th>Salud</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredWorkers.map((worker) => {
                const fullName = [
                  worker.nombres,
                  worker.apellido_paterno,
                  worker.apellido_materno,
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <tr key={worker.id}>
                    <td className="worker-name-cell">{fullName}</td>
                    <td>{worker.rut}</td>
                    <td>{contractByWorker.get(worker.id) ?? "—"}</td>
                    <td>{displayAfp(worker.afp)}</td>
                    <td>
                      {worker.sistema_salud === "Isapre" && worker.isapre_nombre
                        ? `Isapre · ${worker.isapre_nombre}`
                        : worker.sistema_salud ?? "—"}
                    </td>
                    <td>
                      <span
                        className={`worker-status ${worker.activo ? "worker-status-active" : "worker-status-inactive"}`}
                      >
                        {worker.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      <div className="worker-row-actions">
                        <Link href={`/dashboard/trabajadores/${worker.id}`}>Ver ficha</Link>
                        <Link href={`/dashboard/trabajadores/${worker.id}/editar`}>Editar</Link>
                        <WorkerStatusButton
                          active={!worker.activo}
                          id={worker.id}
                          label={worker.activo ? "Desactivar" : "Activar"}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredWorkers.length === 0 && (
                <tr>
                  <td className="worker-empty" colSpan={7}>
                    No se encontraron trabajadores con esos filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="worker-result-count">
          {filteredWorkers.length} {filteredWorkers.length === 1 ? "trabajador" : "trabajadores"}
        </p>
      </section>
    </div>
  );
}

export default function TrabajadoresPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TrabajadoresContent searchParams={searchParams} />
    </Suspense>
  );
}
