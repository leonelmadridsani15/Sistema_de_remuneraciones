import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { payrollPeriodSchema } from "@/lib/validations/payroll";
import { ParametersPanel } from "../parameters-panel";

function currentChilePeriod() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

async function PayrollParametersContent({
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
  const [parameterResult, historyResult] = await Promise.all([
    supabase
      .from("parametros_previsionales")
      .select("*")
      .eq("empresa_id", company.empresa_id)
      .eq("periodo", periodo)
      .maybeSingle(),
    supabase
      .from("parametros_previsionales")
      .select("*")
      .eq("empresa_id", company.empresa_id)
      .order("periodo", { ascending: false })
      .limit(24),
  ]);
  if (parameterResult.error) throw parameterResult.error;
  if (historyResult.error) throw historyResult.error;

  return (
    <div>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Remuneraciones</p>
          <h1>Parámetros del mes</h1>
          <p className="page-description">Configura valores previsionales y tributarios de {company.razon_social}.</p>
        </div>
        <Link className="button button-secondary" href="/liquidaciones">Volver a liquidaciones</Link>
      </header>
      <ParametersPanel
        history={(historyResult.data ?? []).map((item) => ({
          ...item,
          sueldo_minimo: item.sueldo_minimo === null ? null : Number(item.sueldo_minimo),
          valor_uf: item.valor_uf === null ? null : Number(item.valor_uf),
          valor_utm: item.valor_utm === null ? null : Number(item.valor_utm),
          tope_imponible_afp_uf: item.tope_imponible_afp_uf === null ? null : Number(item.tope_imponible_afp_uf),
          tope_imponible_afc_uf: item.tope_imponible_afc_uf === null ? null : Number(item.tope_imponible_afc_uf),
          sis_porcentaje: Number(item.sis_porcentaje),
        }))}
        parameter={parameterResult.data ? {
          ...parameterResult.data,
          sueldo_minimo: parameterResult.data.sueldo_minimo === null ? null : Number(parameterResult.data.sueldo_minimo),
          valor_uf: parameterResult.data.valor_uf === null ? null : Number(parameterResult.data.valor_uf),
          valor_utm: parameterResult.data.valor_utm === null ? null : Number(parameterResult.data.valor_utm),
          tope_imponible_afp_uf: parameterResult.data.tope_imponible_afp_uf === null ? null : Number(parameterResult.data.tope_imponible_afp_uf),
          tope_imponible_afc_uf: parameterResult.data.tope_imponible_afc_uf === null ? null : Number(parameterResult.data.tope_imponible_afc_uf),
          sis_porcentaje: Number(parameterResult.data.sis_porcentaje),
        } : null}
        periodo={periodo}
      />
    </div>
  );
}

export default function PayrollParametersPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PayrollParametersContent searchParams={searchParams} />
    </Suspense>
  );
}
