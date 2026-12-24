import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";
import {
  DepartmentCostChart,
  PayrollCompositionChart,
  PayrollEvolutionChart,
} from "@/components/dashboard/charts";
import {
  formatDashboardPeriod,
  getChileDashboardDate,
  getDashboardResumen,
} from "@/lib/dashboard/resumen";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { requireRole } from "@/lib/permissions/auth";

const money = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const integer = new Intl.NumberFormat("es-CL");

const hours = new Intl.NumberFormat("es-CL", {
  maximumFractionDigits: 2,
});

function DashboardMetricIcon({ name }: { name: "team" | "payroll" | "hours" | "alerts" }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="19"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
      width="19"
    >
      {name === "team" && (
        <>
          <circle cx="9" cy="8" r="3" />
          <path d="M3.5 19v-1.3A4.7 4.7 0 0 1 8.2 13h1.6a4.7 4.7 0 0 1 4.7 4.7V19" />
          <path d="M16 5.3a3 3 0 0 1 0 5.8M17 13.3a4.6 4.6 0 0 1 3.5 4.5V19" />
        </>
      )}
      {name === "payroll" && (
        <>
          <rect height="16" rx="2.5" width="17" x="3.5" y="4" />
          <path d="M7.5 9h9M7.5 13h3M16 16.5h.01" />
        </>
      )}
      {name === "hours" && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7v5l3.5 2" />
        </>
      )}
      {name === "alerts" && (
        <>
          <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </>
      )}
    </svg>
  );
}

async function DashboardContent() {
  await connection();
  const date = getChileDashboardDate();
  const profile = await requireRole(["admin", "superadmin"]);
  const company = await getCurrentCompanyContext(profile);
  const summary = company
    ? await getDashboardResumen(company.empresa_id, date)
    : null;

  return (
    <section className="executive-dashboard">
      <header className="page-heading">
        <div>
          <p className="eyebrow">
            {company ? `Resumen ejecutivo · ${company.razon_social}` : "Resumen ejecutivo"}
          </p>
          <h1>Panel principal</h1>
          <p className="page-description">
            Indicadores de dotación, remuneraciones y tareas que requieren atención.
          </p>
        </div>
        <span className="status-pill">
          <span className="status-dot" />
          Último período: {formatDashboardPeriod(summary?.periodoNomina ?? null)}
        </span>
      </header>

      {!summary ? (
        <div className="dashboard-no-company" role="status">
          No hay una empresa única asociada a este perfil. Asigna una empresa activa para consultar sus indicadores.
        </div>
      ) : (
        <>
          <section aria-label="Indicadores principales" className="dashboard-kpi-grid">
            <article className="dashboard-kpi">
              <div className="dashboard-kpi-heading">
                <p className="dashboard-kpi-label">Dotación activa</p>
                <span className="dashboard-kpi-icon">
                  <DashboardMetricIcon name="team" />
                </span>
              </div>
              <strong className="dashboard-kpi-value">{integer.format(summary.dotacion.activos)}</strong>
              <p className="dashboard-kpi-detail">
                {integer.format(summary.dotacion.inactivos)} inactivos
              </p>
            </article>
            <article className="dashboard-kpi">
              <div className="dashboard-kpi-heading">
                <p className="dashboard-kpi-label">Costo de nómina</p>
                <span className="dashboard-kpi-icon">
                  <DashboardMetricIcon name="payroll" />
                </span>
              </div>
              <strong className="dashboard-kpi-value">{money.format(summary.nomina.totalHaberes)}</strong>
              <p className="dashboard-kpi-detail">
                Líquido: {money.format(summary.nomina.totalLiquido)}
              </p>
            </article>
            <article className="dashboard-kpi">
              <div className="dashboard-kpi-heading">
                <p className="dashboard-kpi-label">Horas extras</p>
                <span className="dashboard-kpi-icon">
                  <DashboardMetricIcon name="hours" />
                </span>
              </div>
              <strong className="dashboard-kpi-value">
                {hours.format(summary.horasExtras.cantidad)} h
              </strong>
              <p className="dashboard-kpi-detail">
                Monto estimado: {money.format(summary.horasExtras.monto)}
              </p>
            </article>
            <article className="dashboard-kpi">
              <div className="dashboard-kpi-heading">
                <p className="dashboard-kpi-label">Pendientes</p>
                <span className="dashboard-kpi-icon">
                  <DashboardMetricIcon name="alerts" />
                </span>
              </div>
              <strong className="dashboard-kpi-value">{integer.format(summary.pendientes.total)}</strong>
              <p className="dashboard-kpi-detail">
                {summary.pendientes.solicitudes} ausencias · {summary.pendientes.liquidaciones} borradores
              </p>
            </article>
          </section>

          <section aria-label="Análisis de remuneraciones" className="dashboard-analytics-grid">
            <article className="dashboard-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <h2>Evolución de nómina</h2>
                  <p>Haberes, descuentos y líquido de los últimos seis períodos</p>
                </div>
              </div>
              <PayrollEvolutionChart data={summary.evolucion} />
            </article>
            <article className="dashboard-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <h2>Costo y dotación por departamento</h2>
                  <p>El costo corresponde al período {formatDashboardPeriod(summary.periodoNomina)}</p>
                </div>
              </div>
              <DepartmentCostChart data={summary.departamentos} />
            </article>
          </section>

          <section aria-label="Composición y alertas" className="dashboard-analytics-grid">
            <article className="dashboard-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <h2>Composición de nómina</h2>
                  <p>Período actual: {formatDashboardPeriod(summary.periodoActual)}</p>
                </div>
              </div>
              <PayrollCompositionChart
                data={summary.composicion}
                hasData={summary.hayLiquidacionesPeriodoActual}
              />
            </article>

            <article className="dashboard-panel dashboard-alert-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <h2>Alertas y tareas</h2>
                  <p>Elementos que requieren revisión o resolución</p>
                </div>
              </div>
              {summary.alertas.length ? (
                <ul className="dashboard-alert-list">
                  {summary.alertas.map((alert) => (
                    <li className="dashboard-alert-item" key={alert.id}>
                      <span className="dashboard-alert-count">{alert.cantidad}</span>
                      <div className="dashboard-alert-copy">
                        <strong>{alert.titulo}</strong>
                        <span>{alert.detalle}</span>
                      </div>
                      <Link href={alert.href}>Revisar</Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="dashboard-all-clear">
                  <span aria-hidden="true" className="dashboard-all-clear-mark">✓</span>
                  <div>
                    <strong>Todo al día</strong>
                    <p>No hay alertas pendientes para esta empresa.</p>
                  </div>
                </div>
              )}
            </article>
          </section>
        </>
      )}
    </section>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
