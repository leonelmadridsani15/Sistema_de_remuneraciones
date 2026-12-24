import "server-only";

import { createClient } from "@/lib/supabase/server";
import { ReportDataError } from "@/lib/reportes/errors";
import type { PayrollReportData, ReportRecord } from "@/lib/reportes/types";
import type { ContractType, PayslipStatus, RemunerationConceptType } from "@/types/database";

const PAGE_SIZE = 1000;
const ID_BATCH_SIZE = 500;

type Page<T> = {
  data: T[] | null;
  error: unknown | null;
};

async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<Page<T>>,
) {
  const rows: T[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
    from += PAGE_SIZE;
  }
}

function batches<T>(items: readonly T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

async function fetchByIds<T>(
  ids: readonly string[],
  fetchBatch: (ids: string[], from: number, to: number) => PromiseLike<Page<T>>,
) {
  const uniqueIds = [...new Set(ids)];
  const result: T[] = [];
  for (const idBatch of batches(uniqueIds, ID_BATCH_SIZE)) {
    result.push(...await fetchAllPages((from, to) => fetchBatch(idBatch, from, to)));
  }
  return result;
}

export async function loadPayrollReportData(
  empresaId: string,
  periodo: string,
  incluirBorrador: boolean,
): Promise<PayrollReportData> {
  const supabase = await createClient();
  const estados: PayslipStatus[] = incluirBorrador
    ? ["emitida", "pagada", "borrador"]
    : ["emitida", "pagada"];
  const [liquidaciones, parameterResult] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase
        .from("liquidaciones")
        .select("id, trabajador_id, contrato_id, periodo, estado, dias_trabajados, sueldo_base, horas_extras_cantidad, horas_extras_monto, gratificacion_legal, total_imponible, total_no_imponible, total_haberes, descuento_afp, descuento_salud, descuento_afc, impuesto_unico, otros_descuentos, total_descuentos, sueldo_liquido")
        .eq("empresa_id", empresaId)
        .eq("periodo", periodo)
        .in("estado", estados)
        .order("trabajador_id", { ascending: true })
        .range(from, to),
    ),
    supabase
      .from("parametros_previsionales")
      .select("valor_uf, tope_imponible_afp_uf, tope_imponible_afc_uf, sis_porcentaje")
      .eq("empresa_id", empresaId)
      .eq("periodo", periodo)
      .maybeSingle(),
  ]);
  if (parameterResult.error) throw parameterResult.error;

  if (!liquidaciones.length) {
    return {
      liquidaciones: [],
      parametros: parameterResult.data
        ? {
            valor_uf: parameterResult.data.valor_uf === null
              ? null
              : Number(parameterResult.data.valor_uf),
            tope_imponible_afp_uf: parameterResult.data.tope_imponible_afp_uf === null
              ? null
              : Number(parameterResult.data.tope_imponible_afp_uf),
            tope_imponible_afc_uf: parameterResult.data.tope_imponible_afc_uf === null
              ? null
              : Number(parameterResult.data.tope_imponible_afc_uf),
            sis_porcentaje: Number(parameterResult.data.sis_porcentaje),
          }
        : null,
    };
  }

  const liquidationIds = liquidaciones.map((row) => row.id);
  const workerIds = liquidaciones.map((row) => row.trabajador_id);
  const contractIds = liquidaciones.map((row) => row.contrato_id);
  const [workers, contracts, details] = await Promise.all([
    fetchByIds(workerIds, (ids, from, to) =>
      supabase
        .from("trabajadores")
        .select("id, rut, nombres, apellido_paterno, apellido_materno, afp, sistema_salud, isapre_nombre")
        .eq("empresa_id", empresaId)
        .in("id", ids)
        .range(from, to),
    ),
    fetchByIds(contractIds, (ids, from, to) =>
      supabase
        .from("contratos")
        .select("id, cargo_id, tipo_contrato")
        .eq("empresa_id", empresaId)
        .in("id", ids)
        .range(from, to),
    ),
    fetchByIds(liquidationIds, (ids, from, to) =>
      supabase
        .from("liquidacion_detalles")
        .select("liquidacion_id, descripcion, tipo, monto")
        .eq("empresa_id", empresaId)
        .in("liquidacion_id", ids)
        .range(from, to),
    ),
  ]);

  const cargoIds = contracts.flatMap((contract) => contract.cargo_id ? [contract.cargo_id] : []);
  const cargos = await fetchByIds(cargoIds, (ids, from, to) =>
    supabase
      .from("cargos")
      .select("id, departamento_id")
      .eq("empresa_id", empresaId)
      .in("id", ids)
      .range(from, to),
  );
  const departmentIds = cargos.flatMap((cargo) =>
    cargo.departamento_id ? [cargo.departamento_id] : [],
  );
  const departments = await fetchByIds(departmentIds, (ids, from, to) =>
    supabase
      .from("departamentos")
      .select("id, nombre")
      .eq("empresa_id", empresaId)
      .in("id", ids)
      .range(from, to),
  );

  const workerById = new Map(workers.map((worker) => [worker.id, worker]));
  const contractById = new Map(contracts.map((contract) => [contract.id, contract]));
  const departmentById = new Map(departments.map((department) => [department.id, department.nombre]));
  const departmentByCargoId = new Map(
    cargos.map((cargo) => [cargo.id, cargo.departamento_id
      ? departmentById.get(cargo.departamento_id) ?? "Sin departamento"
      : "Sin departamento"]),
  );
  const detailsByLiquidation = new Map<string, ReportRecord["detalles"]>();
  for (const detail of details) {
    const existing = detailsByLiquidation.get(detail.liquidacion_id) ?? [];
    existing.push({
      descripcion: detail.descripcion,
      tipo: detail.tipo as RemunerationConceptType,
      monto: Number(detail.monto),
    });
    detailsByLiquidation.set(detail.liquidacion_id, existing);
  }

  const records = liquidaciones.map((row): ReportRecord => {
    const worker = workerById.get(row.trabajador_id);
    if (!worker) {
      throw new ReportDataError("No se pudo asociar una liquidación con su trabajador.");
    }
    const contract = contractById.get(row.contrato_id);
    return {
      periodo: row.periodo,
      estado: row.estado,
      trabajador: {
        rut: worker.rut,
        nombres: worker.nombres,
        apellido_paterno: worker.apellido_paterno,
        apellido_materno: worker.apellido_materno,
        afp: worker.afp,
        sistema_salud: worker.sistema_salud,
        isapre_nombre: worker.isapre_nombre,
      },
      contrato: contract
        ? { tipo_contrato: contract.tipo_contrato as ContractType }
        : null,
      departamento: contract?.cargo_id
        ? departmentByCargoId.get(contract.cargo_id) ?? "Sin departamento"
        : "Sin departamento",
      dias_trabajados: Number(row.dias_trabajados),
      sueldo_base: Number(row.sueldo_base),
      horas_extras_cantidad: Number(row.horas_extras_cantidad),
      horas_extras_monto: Number(row.horas_extras_monto),
      gratificacion_legal: Number(row.gratificacion_legal),
      total_imponible: Number(row.total_imponible),
      total_no_imponible: Number(row.total_no_imponible),
      total_haberes: Number(row.total_haberes),
      descuento_afp: Number(row.descuento_afp),
      descuento_salud: Number(row.descuento_salud),
      descuento_afc: Number(row.descuento_afc),
      impuesto_unico: Number(row.impuesto_unico),
      otros_descuentos: Number(row.otros_descuentos),
      total_descuentos: Number(row.total_descuentos),
      sueldo_liquido: Number(row.sueldo_liquido),
      detalles: detailsByLiquidation.get(row.id) ?? [],
    };
  });

  return {
    liquidaciones: records,
    parametros: parameterResult.data
      ? {
          valor_uf: parameterResult.data.valor_uf === null
            ? null
            : Number(parameterResult.data.valor_uf),
          tope_imponible_afp_uf: parameterResult.data.tope_imponible_afp_uf === null
            ? null
            : Number(parameterResult.data.tope_imponible_afp_uf),
          tope_imponible_afc_uf: parameterResult.data.tope_imponible_afc_uf === null
            ? null
            : Number(parameterResult.data.tope_imponible_afc_uf),
          sis_porcentaje: Number(parameterResult.data.sis_porcentaje),
        }
      : null,
  };
}
