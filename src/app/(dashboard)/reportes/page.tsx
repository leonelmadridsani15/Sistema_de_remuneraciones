import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { FStackLogo } from "@/components/brand/FStackLogo";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { loadPayrollReportData } from "@/lib/reportes/server-data";
import { payrollPeriodSchema } from "@/lib/validations/payroll";
import { PrintButton } from "../liquidaciones/print-button";
import { DownloadReportButton } from "./download-report-button";

function currentChilePeriod() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

function money(value: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
}

function reportUrl(type: "previred" | "lre" | "nomina", periodo: string, includeDraft: boolean) {
  const query = new URLSearchParams({
    periodo,
    incluir_borrador: includeDraft ? "1" : "0",
  });
  return `/api/reportes/${type}?${query.toString()}`;
}

async function ReportesContent({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; incluir_borrador?: string }>;
}) {
  await connection();
  const [params, company] = await Promise.all([
    searchParams,
    getCurrentCompanyContext(),
  ]);
  if (!company) {
    return <section className="worker-card worker-company-required"><h1>Empresa no disponible</h1></section>;
  }

  const periodo = payrollPeriodSchema.safeParse(params.periodo).success
    ? params.periodo!
    : currentChilePeriod();
  const incluirBorrador = params.incluir_borrador === "1";
  const supabase = await createClient();
  const [report, employerResult] = await Promise.all([
    loadPayrollReportData(company.empresa_id, periodo, incluirBorrador),
    supabase
      .from("empresas")
      .select("rut, mostrar_logo_documentos")
      .eq("id", company.empresa_id)
      .maybeSingle(),
  ]);
  if (employerResult.error) throw employerResult.error;
  const records = report.liquidaciones;
  const totals = records.reduce(
    (sum, record) => ({
      imponible: sum.imponible + record.total_imponible,
      legal: sum.legal + record.descuento_afp + record.descuento_salud + record.descuento_afc,
      haberes: sum.haberes + record.total_haberes,
      descuentos: sum.descuentos + record.total_descuentos,
      liquido: sum.liquido + record.sueldo_liquido,
    }),
    { imponible: 0, legal: 0, haberes: 0, descuentos: 0, liquido: 0 },
  );
  const byDepartment = new Map<string, { workers: number; overtime: number; earnings: number }>();
  for (const record of records) {
    const total = byDepartment.get(record.departamento) ?? { workers: 0, overtime: 0, earnings: 0 };
    total.workers += 1;
    total.overtime += record.horas_extras_cantidad;
    total.earnings += record.total_haberes;
    byDepartment.set(record.departamento, total);
  }
  const departments = [...byDepartment.entries()]
    .map(([nombre, values]) => ({ nombre, ...values }))
    .sort((left, right) => left.nombre.localeCompare(right.nombre, "es-CL"));

  const downloads = [
    {
      kind: "previred" as const,
      title: "Archivo de cotizaciones Previred",
      description: "RUT, bases imponibles, AFP, salud, AFC y SIS referencial.",
      label: "Descargar Archivo Previred (.csv)",
    },
    {
      kind: "lre" as const,
      title: "Libro de Remuneraciones LRE",
      description: "Resumen de haberes y descuentos por trabajador; delimitado por punto y coma.",
      label: "Descargar Libro LRE (.csv)",
    },
    {
      kind: "nomina" as const,
      title: "Nómina y centralización",
      description: "Detalle por trabajador, subtotales por departamento y total empresa.",
      label: "Descargar Resumen / Centralización (.csv)",
    },
  ];

  return (
    <div className="report-page">
      <header className="page-heading">
        <div>
          <div className="document-branding report-document-branding">
            {employerResult.data?.mostrar_logo_documentos !== false && (
              <FStackLogo variant="document" />
            )}
            <div className="document-branding-copy">
              <p className="document-company-name">{company.razon_social}</p>
              <p className="document-company-rut">RUT: {employerResult.data?.rut ?? "No informado"}</p>
            </div>
          </div>
          <p className="eyebrow">Exportación de remuneraciones</p>
          <h1>Reportes</h1>
          <p className="page-description">
            Informes del período de {company.razon_social} para revisión administrativa.
          </p>
        </div>
        <div className="worker-detail-actions no-print">
          <Link className="button button-secondary" href={`/liquidaciones?periodo=${encodeURIComponent(periodo)}`}>
            Ver liquidaciones
          </Link>
          <PrintButton />
        </div>
      </header>

      <form action="/reportes" className="worker-card report-filters no-print" method="get">
        <label className="worker-field">
          Período
          <input defaultValue={periodo} name="periodo" type="month" />
        </label>
        <label className="worker-checkbox report-draft-filter">
          <input
            defaultChecked={incluirBorrador}
            name="incluir_borrador"
            type="checkbox"
            value="1"
          />
          Incluir liquidaciones en borrador
        </label>
        <button className="button button-primary" type="submit">Ver período</button>
      </form>

      <section aria-label={`Resumen de nómina ${periodo}`} className="attendance-summary report-summary">
        <article><span>Liquidaciones incluidas</span><strong>{records.length}</strong></article>
        <article><span>Total imponible</span><strong>{money(totals.imponible)}</strong></article>
        <article><span>Cotizaciones previsionales</span><strong>{money(totals.legal)}</strong></article>
        <article><span>Total haberes</span><strong>{money(totals.haberes)}</strong></article>
        <article><span>Total descuentos</span><strong>{money(totals.descuentos)}</strong></article>
        <article><span>Total líquido a pagar</span><strong>{money(totals.liquido)}</strong></article>
      </section>

      <section aria-labelledby="report-download-heading" className="worker-card report-download-section no-print">
        <div className="report-section-heading">
          <div>
            <h2 id="report-download-heading">Archivos descargables</h2>
            <p>Período {periodo} · {incluirBorrador ? "incluye borradores" : "emitidas y pagadas"}</p>
          </div>
        </div>
        <div className="report-download-grid">
          {downloads.map((download) => (
            <article className="report-download-card" key={download.kind}>
              <h3>{download.title}</h3>
              <p>{download.description}</p>
              {records.length ? (
                <DownloadReportButton
                  filename={`${download.kind}-${periodo}.csv`}
                  href={reportUrl(download.kind, periodo, incluirBorrador)}
                  label={download.label}
                />
              ) : (
                <button className="button button-secondary" disabled type="button">{download.label}</button>
              )}
            </article>
          ))}
        </div>
        <p className="report-format-notice">
          Los archivos son bases de exportación calculadas desde las liquidaciones. Antes de declarar,
          revisa los datos y contrástalos con la plantilla y especificación vigente de Previred o Mi DT;
          este resumen LRE no reemplaza los campos obligatorios de carga oficial.
        </p>
      </section>

      <section className="worker-card report-department-section">
        <div className="report-section-heading">
          <div>
            <h2>Resumen por departamento</h2>
            <p>El costo mostrado corresponde a haberes brutos y excluye aportes patronales.</p>
          </div>
        </div>
        <div className="worker-table-wrap">
          <table className="worker-table">
            <thead>
              <tr>
                <th>Departamento</th>
                <th>Trabajadores</th>
                <th>Horas extras</th>
                <th>Costo de remuneraciones</th>
              </tr>
            </thead>
            <tbody>
              {departments.map((department) => (
                <tr key={department.nombre}>
                  <td className="worker-name-cell">{department.nombre}</td>
                  <td>{department.workers}</td>
                  <td>{department.overtime.toFixed(2)}</td>
                  <td>{money(department.earnings)}</td>
                </tr>
              ))}
              {!departments.length && (
                <tr><td className="worker-empty" colSpan={4}>No hay liquidaciones para este período.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function ReportesPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; incluir_borrador?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportesContent searchParams={searchParams} />
    </Suspense>
  );
}
