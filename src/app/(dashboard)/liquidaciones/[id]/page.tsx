import Link from "next/link";
import { notFound } from "next/navigation";
import { FStackLogo } from "@/components/brand/FStackLogo";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "../print-button";
import { PayslipControls } from "../payslip-controls";
import type { RemunerationConceptType } from "@/types/database";

const detailTypeLabels: Record<RemunerationConceptType, string> = {
  haber_imponible: "Haber imponible",
  haber_no_imponible: "Haber no imponible",
  descuento_legal: "Descuento legal",
  descuento_otro: "Otro descuento",
};

const statusLabels = {
  borrador: "Borrador",
  emitida: "Emitida",
  pagada: "Pagada",
  anulada: "Anulada",
} as const;

function money(value: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
}

export default async function PayslipDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, company] = await Promise.all([params, getCurrentCompanyContext()]);
  if (!company) return notFound();

  const supabase = await createClient();
  const [payslipResult, employerResult] = await Promise.all([
    supabase
      .from("liquidaciones")
      .select("*")
      .eq("id", id)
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
  if (payslipResult.error) throw payslipResult.error;
  if (employerResult.error) throw employerResult.error;
  const payslip = payslipResult.data;
  if (!payslip) notFound();

  const [workerResult, detailResult, conceptsResult] = await Promise.all([
    supabase
      .from("trabajadores")
      .select("id, rut, nombres, apellido_paterno, apellido_materno, afp, sistema_salud, isapre_nombre")
      .eq("id", payslip.trabajador_id)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle(),
    supabase
      .from("liquidacion_detalles")
      .select("id, descripcion, tipo, monto")
      .eq("empresa_id", company.empresa_id)
      .eq("liquidacion_id", payslip.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("conceptos_remuneracion")
      .select("id, nombre, tipo, monto_default")
      .eq("empresa_id", company.empresa_id)
      .eq("activo", true)
      .eq("es_fijo", false)
      .order("nombre", { ascending: true }),
  ]);
  if (workerResult.error) throw workerResult.error;
  if (detailResult.error) throw detailResult.error;
  if (conceptsResult.error) throw conceptsResult.error;
  if (!workerResult.data) notFound();

  const workerName = [
    workerResult.data.nombres,
    workerResult.data.apellido_paterno,
    workerResult.data.apellido_materno,
  ].filter(Boolean).join(" ");

  return (
    <div>
      <header className="page-heading no-print">
        <div>
          <p className="eyebrow">Comprobante de liquidación</p>
          <h1>{workerName}</h1>
          <p className="page-description">{workerResult.data.rut} · Período {payslip.periodo}</p>
        </div>
        <div className="worker-detail-actions">
          <Link className="button button-secondary" href={`/trabajadores/${workerResult.data.id}`}>Ficha del trabajador</Link>
          <Link className="button button-secondary" href={`/liquidaciones?periodo=${encodeURIComponent(payslip.periodo)}`}>Volver</Link>
          <PrintButton />
        </div>
      </header>

      <article className="payslip-document">
        <header className="payslip-document-heading">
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
            <h1>Liquidación de sueldo</h1>
            <p>{payslip.periodo}</p>
          </div>
          <span className={`absence-status absence-status-${payslip.estado}`}>
            {statusLabels[payslip.estado]}
          </span>
        </header>

        <section className="payslip-person-data">
          <div><span>Trabajador</span><strong>{workerName}</strong></div>
          <div><span>RUT</span><strong>{workerResult.data.rut}</strong></div>
          <div><span>AFP</span><strong>{workerResult.data.afp ?? "No informada"}</strong></div>
          <div><span>Salud</span><strong>{workerResult.data.sistema_salud ?? "No informada"}{workerResult.data.isapre_nombre ? ` · ${workerResult.data.isapre_nombre}` : ""}</strong></div>
          <div><span>Días trabajados</span><strong>{Number(payslip.dias_trabajados).toFixed(2)} / 30</strong></div>
          <div><span>Fecha de pago</span><strong>{payslip.fecha_pago ?? "Pendiente"}</strong></div>
        </section>

        <section className="payslip-components">
          <h2>Detalle de haberes y descuentos</h2>
          <div className="worker-table-wrap">
            <table className="worker-table">
              <thead><tr><th>Descripción</th><th>Tipo</th><th>Monto</th></tr></thead>
              <tbody>
                {(detailResult.data ?? []).map((detail) => (
                  <tr key={detail.id}>
                    <td>{detail.descripcion}</td>
                    <td>{detailTypeLabels[detail.tipo]}</td>
                    <td>{money(Number(detail.monto))}</td>
                  </tr>
                ))}
                {!detailResult.data?.length && (
                  <tr><td className="worker-empty" colSpan={3}>Sin líneas de detalle guardadas.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="payslip-totals">
          <dl>
            <div><dt>Sueldo base proporcional</dt><dd>{money(Number(payslip.sueldo_base))}</dd></div>
            <div><dt>Horas extras</dt><dd>{Number(payslip.horas_extras_cantidad).toFixed(2)} h · {money(Number(payslip.horas_extras_monto))}</dd></div>
            <div><dt>Gratificación legal</dt><dd>{money(Number(payslip.gratificacion_legal))}</dd></div>
            <div><dt>Total imponible</dt><dd>{money(Number(payslip.total_imponible))}</dd></div>
            <div><dt>Total no imponible</dt><dd>{money(Number(payslip.total_no_imponible))}</dd></div>
            <div><dt>Total haberes</dt><dd>{money(Number(payslip.total_haberes))}</dd></div>
            <div><dt>AFP</dt><dd>{money(Number(payslip.descuento_afp))}</dd></div>
            <div><dt>Salud</dt><dd>{money(Number(payslip.descuento_salud))}</dd></div>
            <div><dt>AFC</dt><dd>{money(Number(payslip.descuento_afc))}</dd></div>
            <div><dt>Impuesto único</dt><dd>{money(Number(payslip.impuesto_unico))}</dd></div>
            <div><dt>Otros descuentos</dt><dd>{money(Number(payslip.otros_descuentos))}</dd></div>
            <div><dt>Total descuentos</dt><dd>{money(Number(payslip.total_descuentos))}</dd></div>
            <div className="payslip-net"><dt>Sueldo líquido</dt><dd>{money(Number(payslip.sueldo_liquido))}</dd></div>
          </dl>
        </section>
        {payslip.observacion && <p className="payslip-observation">{payslip.observacion}</p>}
      </article>

      <PayslipControls
        concepts={(conceptsResult.data ?? []).map((item) => ({
          ...item,
          monto_default: Number(item.monto_default),
        }))}
        estado={payslip.estado}
        id={payslip.id}
      />
    </div>
  );
}
