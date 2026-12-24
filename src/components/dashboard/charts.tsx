"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DashboardDepartamento,
  DashboardResumen,
} from "@/lib/dashboard/resumen";

const currency = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const monthLabels = new Intl.DateTimeFormat("es-CL", {
  month: "short",
  timeZone: "UTC",
});

function formatCurrency(value: number) {
  return currency.format(value);
}

function formatMonth(period: string) {
  const [year, month] = period.split("-").map(Number);
  return monthLabels.format(new Date(Date.UTC(year, month - 1, 1)));
}

function EmptyChart({ children }: { children: string }) {
  return <div className="dashboard-chart-empty">{children}</div>;
}

export function PayrollEvolutionChart({
  data,
}: {
  data: DashboardResumen["evolucion"];
}) {
  const hasData = data.some(
    (row) => row.total_haberes || row.total_descuentos || row.total_liquido,
  );
  if (!hasData) {
    return <EmptyChart>No hay liquidaciones registradas en los últimos seis períodos.</EmptyChart>;
  }

  return (
    <div className="dashboard-chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#e9edf4" strokeDasharray="3 3" vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="periodo"
            tickFormatter={formatMonth}
            tickLine={false}
          />
          <YAxis
            axisLine={false}
            tickFormatter={(value: number) => value === 0 ? "$0" : `$${Math.round(value / 1_000_000)}M`}
            tickLine={false}
            width={48}
          />
          <Tooltip
            formatter={(value, name) => [
              formatCurrency(Number(value)),
              String(name),
            ]}
            labelFormatter={(label) => {
              const [year, month] = String(label).split("-").map(Number);
              return new Intl.DateTimeFormat("es-CL", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(Date.UTC(year, month - 1, 1)));
            }}
          />
          <Legend />
          <Area
            dataKey="total_haberes"
            fill="#ea6a0a"
            fillOpacity={0.12}
            name="Haberes"
            stroke="#ea6a0a"
            strokeWidth={2}
            type="monotone"
          />
          <Area
            dataKey="total_liquido"
            fill="#18181b"
            fillOpacity={0.1}
            name="Líquido"
            stroke="#18181b"
            strokeWidth={2}
            type="monotone"
          />
          <Area
            dataKey="total_descuentos"
            fill="#a1a1aa"
            fillOpacity={0.08}
            name="Descuentos"
            stroke="#a1a1aa"
            strokeWidth={2}
            type="monotone"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DepartmentCostChart({
  data,
}: {
  data: DashboardDepartamento[];
}) {
  const hasData = data.some((row) => row.costo_total || row.trabajadores);
  if (!data.length) {
    return <EmptyChart>Registra departamentos para ver su costo y dotación.</EmptyChart>;
  }
  if (!hasData) {
    return <EmptyChart>No hay costos ni trabajadores asignados a departamentos.</EmptyChart>;
  }

  return (
    <div
      className="dashboard-chart dashboard-chart-tall"
      style={{ height: Math.max(250, data.length * 38) }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 8, right: 12, bottom: 0, left: 8 }}
        >
          <CartesianGrid stroke="#e9edf4" strokeDasharray="3 3" horizontal={false} />
          <XAxis domain={[0, "dataMax"]} hide type="number" xAxisId="cost" />
          <XAxis domain={[0, "dataMax"]} hide type="number" xAxisId="workers" />
          <YAxis
            axisLine={false}
            dataKey="departamento"
            tickLine={false}
            type="category"
            width={110}
          />
          <Tooltip
            formatter={(value, name) => [
              String(name) === "Dotación"
                ? `${Number(value)} trabajador${Number(value) === 1 ? "" : "es"}`
                : formatCurrency(Number(value)),
              String(name),
            ]}
          />
          <Legend />
          <Bar
            barSize={12}
            dataKey="costo_total"
            fill="#ea6a0a"
            name="Costo"
            radius={[0, 4, 4, 0]}
            xAxisId="cost"
          />
          <Bar
            barSize={12}
            dataKey="trabajadores"
            fill="#18181b"
            name="Dotación"
            radius={[0, 4, 4, 0]}
            xAxisId="workers"
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PayrollCompositionChart({
  data,
  hasData,
}: {
  data: DashboardResumen["composicion"];
  hasData: boolean;
}) {
  if (!hasData) {
    return <EmptyChart>No hay liquidaciones del período actual para desglosar.</EmptyChart>;
  }

  const rows = [{ periodo: "Período actual", ...data }];
  return (
    <div className="dashboard-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#e9edf4" strokeDasharray="3 3" vertical={false} />
          <XAxis axisLine={false} dataKey="periodo" tickLine={false} />
          <YAxis
            axisLine={false}
            tickFormatter={(value: number) => value === 0 ? "$0" : `$${Math.round(value / 1_000_000)}M`}
            tickLine={false}
            width={48}
          />
          <Tooltip
            formatter={(value, name) => [
              formatCurrency(Number(value)),
              String(name),
            ]}
          />
          <Legend />
          <Bar dataKey="sueldo_base" fill="#ea6a0a" name="Sueldo base" stackId="payroll" />
          <Bar dataKey="horas_extras" fill="#18181b" name="Horas extras" stackId="payroll" />
          <Bar dataKey="gratificacion_legal" fill="#a1a1aa" name="Gratificación legal" stackId="payroll" />
          <Bar dataKey="descuentos_legales" fill="#d4d4d8" name="Descuentos legales" stackId="payroll" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
