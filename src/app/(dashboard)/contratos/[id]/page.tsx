import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { FStackLogo } from "@/components/brand/FStackLogo";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { ContractControls } from "../contract-controls";

function label(value: string) {
  return {
    indefinido: "Indefinido",
    plazo_fijo: "Plazo fijo",
    obra_faena: "Obra o faena",
    honorarios: "Honorarios",
    anexo_pendiente: "Anexo pendiente",
  }[value] ?? value;
}

async function ContratoDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const [{ id }, company] = await Promise.all([params, getCurrentCompanyContext()]);
  if (!company) notFound();
  const supabase = await createClient();
  const { data: contract, error } = await supabase
    .from("contratos")
    .select("*")
    .eq("id", id)
    .eq("empresa_id", company.empresa_id)
    .maybeSingle();
  if (error) throw error;
  if (!contract) notFound();

  const [{ data: worker, error: workerError }, cargoResult, employerResult] = await Promise.all([
    supabase
      .from("trabajadores")
      .select("id, rut, nombres, apellido_paterno, apellido_materno")
      .eq("id", contract.trabajador_id)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle(),
    contract.cargo_id
      ? supabase
          .from("cargos")
          .select("nombre")
          .eq("id", contract.cargo_id)
          .eq("empresa_id", company.empresa_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("empresas")
      .select(
        "rut, direccion, comuna, ciudad, representante_legal_nombre, representante_legal_rut, mutual_seguridad, mostrar_logo_documentos",
      )
      .eq("id", company.empresa_id)
      .maybeSingle(),
  ]);
  if (workerError) throw workerError;
  if (cargoResult.error) throw cargoResult.error;
  if (employerResult.error) throw employerResult.error;

  const fullName = [worker?.nombres, worker?.apellido_paterno, worker?.apellido_materno]
    .filter(Boolean)
    .join(" ");
  const salary = new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(contract.sueldo_base);

  return (
    <div>
      <header className="page-heading">
        <div>
          <div className="document-branding">
            {employerResult.data?.mostrar_logo_documentos !== false && (
              <FStackLogo variant="document" />
            )}
            <div className="document-branding-copy">
              <p className="document-company-name">{company.razon_social}</p>
              <p className="document-company-rut">RUT: {employerResult.data?.rut ?? "No informado"}</p>
              {(employerResult.data?.direccion || employerResult.data?.comuna || employerResult.data?.ciudad) && (
                <p className="document-company-rut">
                  {[employerResult.data.direccion, employerResult.data.comuna, employerResult.data.ciudad]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              )}
              {employerResult.data?.mutual_seguridad && (
                <p className="document-company-rut">Mutual: {employerResult.data.mutual_seguridad}</p>
              )}
              {employerResult.data?.representante_legal_nombre && (
                <p className="document-company-rut">
                  Representante legal: {employerResult.data.representante_legal_nombre}
                  {employerResult.data.representante_legal_rut
                    ? ` · RUT ${employerResult.data.representante_legal_rut}`
                    : ""}
                </p>
              )}
            </div>
          </div>
          <p className="eyebrow">Ficha del contrato</p>
          <h1>{fullName || "Contrato"}</h1>
          <p className="page-description">{worker?.rut ?? "Trabajador no disponible"} · {company.razon_social}</p>
        </div>
        <div className="worker-detail-actions">
          <Link className="button button-secondary" href="/contratos">Volver al listado</Link>
          <Link className="button button-primary" href={`/contratos/${id}/editar`}>Editar contrato</Link>
          <ContractControls id={id} active={contract.estado !== "finalizado"} hasDocument={Boolean(contract.documento_url)} />
        </div>
      </header>
      <div className="worker-detail-grid">
        <section className="worker-detail-card">
          <h2>Condiciones laborales</h2>
          <dl className="worker-data-list">
            <div><dt>Trabajador</dt><dd>{fullName || "—"}</dd></div>
            <div><dt>Cargo</dt><dd>{cargoResult.data?.nombre ?? "Sin cargo"}</dd></div>
            <div><dt>Tipo de contrato</dt><dd>{label(contract.tipo_contrato)}</dd></div>
            <div><dt>Estado</dt><dd>{label(contract.estado)}</dd></div>
            <div><dt>Fecha de inicio</dt><dd>{contract.fecha_inicio}</dd></div>
            <div><dt>Fecha de término</dt><dd>{contract.fecha_termino ?? "Indefinido"}</dd></div>
            <div><dt>Sueldo base</dt><dd>{salary}</dd></div>
            <div><dt>Gratificación legal</dt><dd>{contract.gratificacion_legal ? "Sí" : "No"}</dd></div>
            <div><dt>Horas semanales</dt><dd>{contract.horas_semanales}</dd></div>
          </dl>
        </section>
        <section className="worker-detail-card">
          <h2>Documento adjunto</h2>
          {contract.documento_nombre ? (
            <>
              <p className="worker-no-contract">{contract.documento_nombre}</p>
              <ContractControls id={id} active={false} hasDocument />
              <Link className="button button-secondary" href={`/contratos/${id}/editar`}>Reemplazar documento</Link>
            </>
          ) : (
            <>
              <p className="worker-no-contract">No hay un documento adjunto a este contrato.</p>
              <Link className="button button-secondary" href={`/contratos/${id}/editar`}>Adjuntar documento</Link>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function ContratoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ContratoDetailContent params={params} />
    </Suspense>
  );
}
