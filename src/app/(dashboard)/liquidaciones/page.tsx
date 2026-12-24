import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { payrollPeriodSchema } from "@/lib/validations/payroll";
import { PayrollPanel, type PayslipRow } from "./payroll-panel";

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

async function LiquidacionesContent({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  await connection();
  const [params, company] = await Promise.all([searchParams, getCurrentCompanyContext()]);
  if (!company) {
    return <section className="worker-card worker-company-required"><h1>Empresa no disponible</h1></section>;
  }

  const periodo = payrollPeriodSchema.safeParse(params.periodo).success
    ? params.periodo!
    : currentChilePeriod();
  const supabase = await createClient();
  const [payrollResult, parameterResult] = await Promise.all([
    supabase
      .from("liquidaciones")
      .select("id, trabajador_id, sueldo_base, total_haberes, total_descuentos, sueldo_liquido, estado")
      .eq("empresa_id", company.empresa_id)
      .eq("periodo", periodo)
      .order("created_at", { ascending: false }),
    supabase
      .from("parametros_previsionales")
      .select("id")
      .eq("empresa_id", company.empresa_id)
      .eq("periodo", periodo)
      .maybeSingle(),
  ]);
  if (payrollResult.error) throw payrollResult.error;
  if (parameterResult.error) throw parameterResult.error;

  const workerIds = [...new Set((payrollResult.data ?? []).map((item) => item.trabajador_id))];
  const workerById = new Map<string, { name: string; rut: string }>();
  if (workerIds.length) {
    const { data: workers, error } = await supabase
      .from("trabajadores")
      .select("id, rut, nombres, apellido_paterno, apellido_materno")
      .eq("empresa_id", company.empresa_id)
      .in("id", workerIds);
    if (error) throw error;
    for (const worker of workers ?? []) {
      workerById.set(worker.id, {
        name: [worker.nombres, worker.apellido_paterno, worker.apellido_materno]
          .filter(Boolean)
          .join(" ") || "Trabajador",
        rut: worker.rut,
      });
    }
  }

  const rows: PayslipRow[] = (payrollResult.data ?? []).map((item) => {
    const worker = workerById.get(item.trabajador_id);
    return {
      id: item.id,
      trabajador_id: item.trabajador_id,
      trabajador: worker?.name ?? "Trabajador",
      rut: worker?.rut ?? "",
      sueldo_base: Number(item.sueldo_base),
      total_haberes: Number(item.total_haberes),
      total_descuentos: Number(item.total_descuentos),
      sueldo_liquido: Number(item.sueldo_liquido),
      estado: item.estado,
    };
  });
  const payableRows = rows.filter((item) => item.estado !== "anulada");
  const totals = payableRows.reduce(
    (sum, item) => ({
      earnings: sum.earnings + item.total_haberes,
      deductions: sum.deductions + item.total_descuentos,
      net: sum.net + item.sueldo_liquido,
    }),
    { earnings: 0, deductions: 0, net: 0 },
  );
  const statusCounts = {
    borrador: rows.filter((row) => row.estado === "borrador").length,
    emitida: rows.filter((row) => row.estado === "emitida").length,
    pagada: rows.filter((row) => row.estado === "pagada").length,
    anulada: rows.filter((row) => row.estado === "anulada").length,
  };

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Ciclo de remuneraciones</p>
          <h1>Liquidaciones</h1>
          <p className="page-description">Genera y administra los borradores de {company.razon_social}.</p>
        </div>
        <Link className="button button-secondary" href="/liquidaciones/conceptos">Configurar conceptos</Link>
      </header>

      {!parameterResult.data && (
        <section className="worker-company-required payroll-setup-warning">
          <strong>Faltan parámetros previsionales para {periodo}.</strong>
          <Link className="button button-secondary" href={`/liquidaciones/parametros?periodo=${encodeURIComponent(periodo)}`}>
            Configurar período
          </Link>
        </section>
      )}

      <section aria-label={`Resumen de liquidaciones ${periodo}`} className="attendance-summary payroll-summary">
        <article><span>Total haberes</span><strong>{money(totals.earnings)}</strong></article>
        <article><span>Total descuentos</span><strong>{money(totals.deductions)}</strong></article>
        <article><span>Total líquido a pagar</span><strong>{money(totals.net)}</strong></article>
        <article><span>Estados</span><strong>{statusCounts.borrador} borr. · {statusCounts.emitida} emit. · {statusCounts.pagada} pag.</strong></article>
      </section>

      <PayrollPanel periodo={periodo} rows={rows} />
    </div>
  );
}

export default function LiquidacionesPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LiquidacionesContent searchParams={searchParams} />
    </Suspense>
  );
}
