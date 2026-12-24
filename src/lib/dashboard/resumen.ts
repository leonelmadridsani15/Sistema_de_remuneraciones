import "server-only";

import type { Liquidacion } from "@/types/database";
import { createClient } from "@/lib/supabase/server";

type DashboardLiquidacion = Pick<
  Liquidacion,
  | "periodo"
  | "trabajador_id"
  | "contrato_id"
  | "sueldo_base"
  | "horas_extras_cantidad"
  | "horas_extras_monto"
  | "gratificacion_legal"
  | "total_haberes"
  | "total_descuentos"
  | "total_descuentos_legales"
  | "sueldo_liquido"
  | "estado"
>;

export type DashboardDepartamento = {
  departamento: string;
  trabajadores: number;
  costo_total: number;
};

export type DashboardAlerta = {
  id: string;
  titulo: string;
  detalle: string;
  cantidad: number;
  href: string;
};

export type DashboardResumen = {
  periodoActual: string;
  periodoNomina: string | null;
  hayLiquidacionesPeriodoActual: boolean;
  dotacion: {
    activos: number;
    inactivos: number;
  };
  nomina: {
    totalHaberes: number;
    totalLiquido: number;
  };
  horasExtras: {
    cantidad: number;
    monto: number;
  };
  pendientes: {
    solicitudes: number;
    liquidaciones: number;
    total: number;
  };
  evolucion: Array<{
    periodo: string;
    total_haberes: number;
    total_descuentos: number;
    total_liquido: number;
  }>;
  departamentos: DashboardDepartamento[];
  composicion: {
    sueldo_base: number;
    horas_extras: number;
    gratificacion_legal: number;
    descuentos_legales: number;
  };
  alertas: DashboardAlerta[];
};

type DashboardDate = {
  hoy: string;
  periodo: string;
};

const LIQUIDACIONES_SELECT =
  "periodo, trabajador_id, contrato_id, sueldo_base, horas_extras_cantidad, horas_extras_monto, gratificacion_legal, total_haberes, total_descuentos, total_descuentos_legales, sueldo_liquido, estado";
const PAGE_SIZE = 500;

async function getAllPages<Row>(
  getPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>,
) {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await getPage(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

function getLastSixPeriods(currentPeriod: string) {
  const [year, month] = currentPeriod.split("-").map(Number);
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 + index - 5, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

function formatPeriod(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CL", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function sum(
  liquidaciones: readonly DashboardLiquidacion[],
  getValue: (liquidacion: DashboardLiquidacion) => number,
) {
  return liquidaciones.reduce((total, liquidacion) => total + Number(getValue(liquidacion) || 0), 0);
}

function daysBetween(firstDate: string, secondDate: string) {
  const first = new Date(`${firstDate}T00:00:00Z`).getTime();
  const second = new Date(`${secondDate}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((second - first) / 86_400_000));
}

export function getChileDashboardDate(now = new Date()): DashboardDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const dateParts = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const hoy = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
  return { hoy, periodo: hoy.slice(0, 7) };
}

export function formatDashboardPeriod(period: string | null) {
  return period ? formatPeriod(period) : "Sin liquidaciones";
}

export async function getDashboardResumen(
  empresaId: string,
  { hoy, periodo }: DashboardDate,
): Promise<DashboardResumen> {
  const supabase = await createClient();
  const periods = getLastSixPeriods(periodo);
  const firstPeriod = periods[0];
  const next30Days = new Date(`${hoy}T00:00:00Z`);
  next30Days.setUTCDate(next30Days.getUTCDate() + 30);
  const hasta30Dias = next30Days.toISOString().slice(0, 10);

  const [
    workers,
    currentContracts,
    liquidaciones,
    latestPeriodResult,
    departmentRows,
    cargos,
    absencesResult,
    finiquitosResult,
  ] = await Promise.all([
    getAllPages((from, to) => supabase
      .from("trabajadores")
      .select("id, activo")
      .eq("empresa_id", empresaId)
      .range(from, to)),
    getAllPages((from, to) => supabase
      .from("contratos")
      .select("id, trabajador_id, cargo_id, tipo_contrato, fecha_inicio, fecha_termino")
      .eq("empresa_id", empresaId)
      .eq("estado", "vigente")
      .range(from, to)),
    getAllPages((from, to) => supabase
      .from("liquidaciones")
      .select(LIQUIDACIONES_SELECT)
      .eq("empresa_id", empresaId)
      .gte("periodo", firstPeriod)
      .lte("periodo", periodo)
      .neq("estado", "anulada")
      .range(from, to)),
    supabase
      .from("liquidaciones")
      .select("periodo")
      .eq("empresa_id", empresaId)
      .neq("estado", "anulada")
      .order("periodo", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getAllPages((from, to) => supabase
      .from("departamentos")
      .select("id, nombre")
      .eq("empresa_id", empresaId)
      .order("nombre", { ascending: true })
      .range(from, to)),
    getAllPages((from, to) => supabase
      .from("cargos")
      .select("id, departamento_id")
      .eq("empresa_id", empresaId)
      .range(from, to)),
    supabase
      .from("solicitudes_ausencia")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", empresaId)
      .eq("estado", "pendiente"),
    supabase
      .from("finiquitos")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", empresaId)
      .eq("estado", "borrador"),
  ]);

  if (latestPeriodResult.error) throw latestPeriodResult.error;
  if (absencesResult.error) throw absencesResult.error;
  if (finiquitosResult.error) throw finiquitosResult.error;

  const activeWorkers = workers.filter((worker) => worker.activo);
  const payrollEntries = liquidaciones as DashboardLiquidacion[];
  const currentPeriodLiquidaciones = liquidaciones.filter((row) => row.periodo === periodo);
  const payrollPeriod = latestPeriodResult.data?.periodo ?? null;
  const payrollRows: DashboardLiquidacion[] = payrollPeriod
    ? payrollEntries.filter((row) => row.periodo === payrollPeriod)
    : [];
  if (payrollPeriod && payrollRows.length === 0) {
    payrollRows.push(...await getAllPages((from, to) => supabase
      .from("liquidaciones")
      .select(LIQUIDACIONES_SELECT)
      .eq("empresa_id", empresaId)
      .eq("periodo", payrollPeriod)
      .neq("estado", "anulada")
      .range(from, to)));
  }
  const activeById = new Set(activeWorkers.map((worker) => worker.id));
  const cargoDepartmentById = new Map(cargos.map((cargo) => [cargo.id, cargo.departamento_id]));

  const currentContractIds = new Set(currentContracts.map((contract) => contract.id));
  const historicalContractIds = [...new Set(
    [...payrollEntries, ...payrollRows].map((row) => row.contrato_id),
  )]
    .filter((id) => !currentContractIds.has(id));
  const historicalContractChunks = Array.from(
    { length: Math.ceil(historicalContractIds.length / 300) },
    (_, index) => historicalContractIds.slice(index * 300, (index + 1) * 300),
  );
  const historicalContractResults = await Promise.all(
    historicalContractChunks.map((ids) =>
      supabase
        .from("contratos")
        .select("id, trabajador_id, cargo_id")
        .eq("empresa_id", empresaId)
        .in("id", ids),
    ),
  );
  for (const result of historicalContractResults) {
    if (result.error) throw result.error;
  }
  const historicalContracts = historicalContractResults.flatMap(
    (result) => result.data ?? [],
  );

  const contractById = new Map(
    [...currentContracts, ...historicalContracts].map((contract) => [contract.id, contract]),
  );
  const departmentStats = new Map(
    departmentRows.map((department) => [
      department.id,
      { departamento: department.nombre, trabajadores: 0, costo_total: 0 },
    ]),
  );
  const currentWorkerDepartments = new Map<string, string>();
  const sortedCurrentContracts = [...currentContracts].sort((first, second) =>
    second.fecha_inicio.localeCompare(first.fecha_inicio),
  );

  for (const contract of sortedCurrentContracts) {
    if (
      !activeById.has(contract.trabajador_id)
      || contract.fecha_inicio > hoy
      || (contract.fecha_termino !== null && contract.fecha_termino < hoy)
      || currentWorkerDepartments.has(contract.trabajador_id)
    ) {
      continue;
    }
    const departmentId = contract.cargo_id
      ? cargoDepartmentById.get(contract.cargo_id)
      : null;
    if (departmentId && departmentStats.has(departmentId)) {
      currentWorkerDepartments.set(contract.trabajador_id, departmentId);
      const stats = departmentStats.get(departmentId);
      if (stats) stats.trabajadores += 1;
    }
  }

  let unassignedWorkers = 0;
  for (const worker of activeWorkers) {
    if (!currentWorkerDepartments.has(worker.id)) unassignedWorkers += 1;
  }

  let unassignedCost = 0;
  for (const liquidacion of payrollRows) {
    const contract = contractById.get(liquidacion.contrato_id);
    const departmentId = contract?.cargo_id
      ? cargoDepartmentById.get(contract.cargo_id)
      : null;
    const stats = departmentId ? departmentStats.get(departmentId) : undefined;
    if (stats) {
      stats.costo_total += Number(liquidacion.total_haberes) || 0;
    } else {
      unassignedCost += Number(liquidacion.total_haberes) || 0;
    }
  }

  const departmentCosts = [...departmentStats.values()].sort(
    (first, second) => second.costo_total - first.costo_total,
  );
  if (departmentRows.length && (unassignedWorkers || unassignedCost)) {
    departmentCosts.push({
      departamento: "Sin departamento",
      trabajadores: unassignedWorkers,
      costo_total: unassignedCost,
    });
  }

  const evolution = periods.map((month) => {
    const rows = payrollEntries.filter((row) => row.periodo === month);
    return {
      periodo: month,
      total_haberes: sum(rows, (row) => row.total_haberes),
      total_descuentos: sum(rows, (row) => row.total_descuentos),
      total_liquido: sum(rows, (row) => row.sueldo_liquido),
    };
  });
  const currentDrafts = currentPeriodLiquidaciones.filter((row) => row.estado === "borrador").length;
  const pendingAbsences = absencesResult.count ?? 0;
  const pendingFiniquitos = finiquitosResult.count ?? 0;

  const upcomingContracts = currentContracts
    .filter((contract) =>
      contract.tipo_contrato === "plazo_fijo"
      && contract.fecha_termino !== null
      && contract.fecha_termino >= hoy
      && contract.fecha_termino <= hasta30Dias,
    )
    .sort((first, second) =>
      (first.fecha_termino ?? "").localeCompare(second.fecha_termino ?? ""),
    );
  const alerts: DashboardAlerta[] = [];

  if (upcomingContracts.length) {
    const nextDueDate = upcomingContracts[0].fecha_termino;
    const daysUntilNextDue = nextDueDate ? daysBetween(hoy, nextDueDate) : 0;
    alerts.push({
      id: "contratos",
      titulo: `${upcomingContracts.length} contrato${upcomingContracts.length === 1 ? "" : "s"} a plazo fijo por vencer`,
      detalle: `Próximo vencimiento en ${daysUntilNextDue} día${daysUntilNextDue === 1 ? "" : "s"}.`,
      cantidad: upcomingContracts.length,
      href: "/contratos",
    });
  }
  if (currentDrafts) {
    alerts.push({
      id: "liquidaciones",
      titulo: `${currentDrafts} liquidación${currentDrafts === 1 ? "" : "es"} en borrador`,
      detalle: `Período ${periodo}.`,
      cantidad: currentDrafts,
      href: "/liquidaciones",
    });
  }
  if (pendingAbsences) {
    alerts.push({
      id: "ausencias",
      titulo: `${pendingAbsences} solicitud${pendingAbsences === 1 ? "" : "es"} de ausencia pendiente${pendingAbsences === 1 ? "" : "s"}`,
      detalle: "Revisa las solicitudes para resolverlas.",
      cantidad: pendingAbsences,
      href: "/ausencias",
    });
  }
  if (pendingFiniquitos) {
    alerts.push({
      id: "finiquitos",
      titulo: `${pendingFiniquitos} finiquito${pendingFiniquitos === 1 ? "" : "s"} en borrador`,
      detalle: "Revisa los cálculos antes de emitir.",
      cantidad: pendingFiniquitos,
      href: "/finiquitos",
    });
  }

  return {
    periodoActual: periodo,
    periodoNomina: payrollPeriod,
    hayLiquidacionesPeriodoActual: currentPeriodLiquidaciones.length > 0,
    dotacion: {
      activos: activeWorkers.length,
      inactivos: workers.length - activeWorkers.length,
    },
    nomina: {
      totalHaberes: sum(payrollRows, (row) => row.total_haberes),
      totalLiquido: sum(payrollRows, (row) => row.sueldo_liquido),
    },
    horasExtras: {
      cantidad: sum(payrollRows, (row) => row.horas_extras_cantidad),
      monto: sum(payrollRows, (row) => row.horas_extras_monto),
    },
    pendientes: {
      solicitudes: pendingAbsences,
      liquidaciones: currentDrafts,
      total: pendingAbsences + currentDrafts,
    },
    evolucion: evolution,
    departamentos: departmentCosts,
    composicion: {
      sueldo_base: sum(currentPeriodLiquidaciones, (row) => row.sueldo_base),
      horas_extras: sum(currentPeriodLiquidaciones, (row) => row.horas_extras_monto),
      gratificacion_legal: sum(currentPeriodLiquidaciones, (row) => row.gratificacion_legal),
      descuentos_legales: sum(currentPeriodLiquidaciones, (row) => row.total_descuentos_legales),
    },
    alertas: alerts,
  };
}
