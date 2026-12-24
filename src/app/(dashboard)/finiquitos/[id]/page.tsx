import Link from "next/link";
import { notFound } from "next/navigation";
import { FStackLogo } from "@/components/brand/FStackLogo";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { finiquitoStatusLabels, terminationCauseLabels } from "@/lib/finiquitos/labels";
import { FiniquitoControls } from "../finiquito-controls";
import { PrintButton } from "../../liquidaciones/print-button";
import type { FiniquitoStatus, TerminationCause } from "@/types/database";

function money(value: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
}

export default async function FiniquitoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, company] = await Promise.all([params, getCurrentCompanyContext()]);
  if (!company) return notFound();

  const supabase = await createClient();
  const { data: finiquito, error: finiquitoError } = await supabase
    .from("finiquitos")
    .select("*")
    .eq("id", id)
    .eq("empresa_id", company.empresa_id)
    .maybeSingle();
  if (finiquitoError) throw finiquitoError;
  if (!finiquito) notFound();

  const [workerResult, employerResult] = await Promise.all([
    supabase
      .from("trabajadores")
      .select("id, rut, nombres, apellido_paterno, apellido_materno")
      .eq("id", finiquito.trabajador_id)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle(),
    supabase
      .from("empresas")
      .select(
        "rut, direccion, comuna, ciudad, representante_legal_nombre, representante_legal_rut, mutual_seguridad, mostrar_logo_documentos",
      )
      .eq("id", company.empresa_id)
      .maybeSingle(),
  ]);
  if (workerResult.error) throw workerResult.error;
  if (employerResult.error) throw employerResult.error;
  if (!workerResult.data) notFound();

  const workerName = [
    workerResult.data.nombres,
    workerResult.data.apellido_paterno,
    workerResult.data.apellido_materno,
  ].filter(Boolean).join(" ");
  const status = finiquito.estado as FiniquitoStatus;
  const cause = finiquito.causal_termino as TerminationCause;
  const earnings = ([
    ["Vacaciones proporcionales", Number(finiquito.monto_vacaciones_proporcionales)],
    ["Indemnización sustitutiva de aviso previo", Number(finiquito.monto_mes_aviso)],
    ["Indemnización por años de servicio", Number(finiquito.monto_anos_servicio)],
    ["Otros haberes", Number(finiquito.otros_haberes)],
  ] as [string, number][]).filter(([, amount]) => amount > 0);
  const deductions = ([
    ["Descuento AFC empleador", Number(finiquito.descuentos_afc_empleador)],
    ["Otros descuentos", Number(finiquito.otros_descuentos)],
  ] as [string, number][]).filter(([, amount]) => amount > 0);

  return (
    <div>
      <header className="page-heading no-print">
        <div>
          <p className="eyebrow">Documento de término laboral</p>
          <h1>Finiquito · {workerName}</h1>
          <p className="page-description">{workerResult.data.rut} · {company.razon_social}</p>
        </div>
        <div className="worker-detail-actions">
          <Link className="button button-secondary" href="/finiquitos">Volver a finiquitos</Link>
          <PrintButton />
        </div>
      </header>

      <article className="finiquito-document">
        <header className="finiquito-document-heading">
          <div>
            <div className="document-branding">
              {employerResult.data?.mostrar_logo_documentos !== false && (
                <FStackLogo variant="document" />
              )}
              <div className="document-branding-copy">
                <p className="document-company-name">{company.razon_social}</p>
                <p className="document-company-rut">RUT: {employerResult.data?.rut ?? "No informado"}</p>
                {employerResult.data?.mutual_seguridad && (
                  <p className="document-company-rut">Mutual: {employerResult.data.mutual_seguridad}</p>
                )}
              </div>
            </div>
            <h1>Finiquito de contrato de trabajo</h1>
            <p>Documento referencial · {finiquito.fecha_termino}</p>
          </div>
          <span className={`absence-status absence-status-${status}`}>{finiquitoStatusLabels[status]}</span>
        </header>

        <p className="finiquito-legal-note">
          Modelo para revisión de las partes y ratificación ante ministro de fe. No reemplaza
          la revisión de los antecedentes legales específicos del término.
        </p>

        <section className="finiquito-document-parties">
          <div>
            <span>Empleador</span>
            <strong>{company.razon_social}</strong>
            <small>RUT: {employerResult.data?.rut ?? "No informado"}</small>
            {employerResult.data?.direccion && (
              <small>
                {employerResult.data.direccion}
                {employerResult.data.comuna ? `, ${employerResult.data.comuna}` : ""}
                {employerResult.data.ciudad ? `, ${employerResult.data.ciudad}` : ""}
              </small>
            )}
          </div>
          <div>
            <span>Trabajador</span>
            <strong>{workerName}</strong>
            <small>RUT: {workerResult.data.rut}</small>
          </div>
        </section>

        <section className="finiquito-document-facts">
          <div><span>Fecha de inicio</span><strong>{finiquito.fecha_inicio_contrato}</strong></div>
          <div><span>Fecha de término</span><strong>{finiquito.fecha_termino}</strong></div>
          <div><span>Causal</span><strong>{terminationCauseLabels[cause]}</strong></div>
          <div><span>Aviso previo de 30 días</span><strong>{finiquito.aviso_previo_dado ? "Sí" : "No"}</strong></div>
          <div><span>Años de servicio reconocidos</span><strong>{finiquito.anos_servicio} (máximo legal aplicado: 11)</strong></div>
          <div><span>Base mensual de cálculo</span><strong>{money(Number(finiquito.base_calculo_mensual))}</strong></div>
          <div><span>Vacaciones pendientes</span><strong>{Number(finiquito.dias_vacaciones_pendientes).toFixed(2)} días</strong></div>
        </section>

        <section className="finiquito-document-breakdown">
          <h2>Detalle de haberes y descuentos</h2>
          <div className="worker-table-wrap">
            <table className="worker-table">
              <thead><tr><th>Concepto</th><th>Haberes</th><th>Descuentos</th></tr></thead>
              <tbody>
                {earnings.map(([label, amount]) => (
                  <tr key={label}><td>{label}</td><td>{money(amount)}</td><td>—</td></tr>
                ))}
                {deductions.map(([label, amount]) => (
                  <tr key={label}><td>{label}</td><td>—</td><td>{money(amount)}</td></tr>
                ))}
                {!earnings.length && !deductions.length && (
                  <tr><td className="worker-empty" colSpan={3}>Sin movimientos distintos de cero.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <dl className="finiquito-document-totals">
            <div><dt>Total haberes</dt><dd>{money(Number(finiquito.total_haberes))}</dd></div>
            <div><dt>Total descuentos</dt><dd>{money(Number(finiquito.total_descuentos))}</dd></div>
            <div className="finiquito-document-net"><dt>Total líquido del finiquito</dt><dd>{money(Number(finiquito.total_finiquito))}</dd></div>
          </dl>
        </section>

        <p className="finiquito-receipt-statement">
          Las partes dejan constancia de los montos detallados en este documento. La recepción
          conforme del pago debe confirmarse al efectuarlo y ratificarse conforme a la normativa aplicable.
        </p>
        {finiquito.observacion && (
          <p className="finiquito-observation"><strong>Observación:</strong> {finiquito.observacion}</p>
        )}

        <section className="finiquito-signatures">
          <div>
            <span>Firma empleador o representante</span>
            <small>
              Nombre y RUT: {employerResult.data?.representante_legal_nombre ?? "________________"}
              {employerResult.data?.representante_legal_rut
                ? ` · ${employerResult.data.representante_legal_rut}`
                : " · ________________"}
            </small>
          </div>
          <div><span>Firma trabajador</span><small>Nombre y RUT: ______________________________</small></div>
          <div><span>Ministro de fe / ratificación</span><small>Nombre, calidad y fecha: _____________________</small></div>
        </section>
      </article>

      <section className="worker-card finiquito-detail-controls no-print">
        <h2>Estado del finiquito</h2>
        <FiniquitoControls estado={status} id={finiquito.id} />
      </section>
    </div>
  );
}
