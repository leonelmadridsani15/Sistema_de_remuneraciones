import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { ContractType } from "@/types/database";
import type { ValidatedFiniquitoInput } from "@/lib/validations/finiquito";
import type { FiniquitoCalculationInput } from "@/lib/finiquitos/calculo";

const PAGE_SIZE = 1000;
const ID_BATCH_SIZE = 400;

type Page<T> = { data: T[] | null; error: unknown | null };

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
  const rows: T[] = [];
  for (const idBatch of batches([...new Set(ids)], ID_BATCH_SIZE)) {
    rows.push(...await fetchAllPages((from, to) => fetchBatch(idBatch, from, to)));
  }
  return rows;
}

export class FiniquitoDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FiniquitoDataError";
  }
}

export type FiniquitoCandidate = {
  trabajador_id: string;
  contrato_id: string;
  rut: string;
  nombre: string;
  tipo_contrato: ContractType;
  fecha_inicio: string;
  sueldo_base: number;
  base_calculo_mensual: number;
};

export async function loadFiniquitoCandidates(
  empresaId: string,
  fechaActual: string,
): Promise<FiniquitoCandidate[]> {
  const supabase = await createClient();
  const [workers, contracts] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase
        .from("trabajadores")
        .select("id, rut, nombres, apellido_paterno, apellido_materno")
        .eq("empresa_id", empresaId)
        .eq("activo", true)
        .order("apellido_paterno", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("contratos")
        .select("id, trabajador_id, tipo_contrato, fecha_inicio, sueldo_base")
        .eq("empresa_id", empresaId)
        .eq("estado", "vigente")
        .neq("tipo_contrato", "honorarios")
        .lte("fecha_inicio", fechaActual)
        .order("fecha_inicio", { ascending: false })
        .range(from, to),
    ),
  ]);
  const workerById = new Map(workers.map((worker) => [worker.id, worker]));
  const eligibleContracts = contracts.filter((contract) => workerById.has(contract.trabajador_id));
  if (!eligibleContracts.length) return [];

  const payrolls = await fetchByIds(
    eligibleContracts.map((contract) => contract.id),
    (ids, from, to) =>
      supabase
        .from("liquidaciones")
        .select("contrato_id, total_haberes")
        .eq("empresa_id", empresaId)
        .in("contrato_id", ids)
        .in("estado", ["emitida", "pagada"])
        .order("periodo", { ascending: false })
        .range(from, to),
  );
  const latestPayrollByContract = new Map<string, number>();
  for (const payroll of payrolls) {
    if (!latestPayrollByContract.has(payroll.contrato_id)) {
      latestPayrollByContract.set(payroll.contrato_id, Number(payroll.total_haberes));
    }
  }

  return eligibleContracts.map((contract) => {
    const worker = workerById.get(contract.trabajador_id)!;
    const name = [
      worker.nombres,
      worker.apellido_paterno,
      worker.apellido_materno,
    ].filter(Boolean).join(" ");
    const salary = Number(contract.sueldo_base);
    return {
      trabajador_id: worker.id,
      contrato_id: contract.id,
      rut: worker.rut,
      nombre: name || "Trabajador",
      tipo_contrato: contract.tipo_contrato as ContractType,
      fecha_inicio: contract.fecha_inicio,
      sueldo_base: salary,
      base_calculo_mensual: latestPayrollByContract.get(contract.id) || salary,
    };
  });
}

export async function loadFiniquitoCalculationInput(
  empresaId: string,
  input: ValidatedFiniquitoInput,
): Promise<FiniquitoCalculationInput> {
  const supabase = await createClient();
  const period = input.fecha_termino.slice(0, 7);
  const [workerResult, contractResult, parameterResult] = await Promise.all([
    supabase
      .from("trabajadores")
      .select("id, activo")
      .eq("id", input.trabajador_id)
      .eq("empresa_id", empresaId)
      .maybeSingle(),
    supabase
      .from("contratos")
      .select("id, trabajador_id, tipo_contrato, fecha_inicio, sueldo_base, estado")
      .eq("id", input.contrato_id)
      .eq("trabajador_id", input.trabajador_id)
      .eq("empresa_id", empresaId)
      .eq("estado", "vigente")
      .maybeSingle(),
    supabase
      .from("parametros_previsionales")
      .select("valor_uf")
      .eq("empresa_id", empresaId)
      .eq("periodo", period)
      .maybeSingle(),
  ]);
  if (workerResult.error) throw workerResult.error;
  if (contractResult.error) throw contractResult.error;
  if (parameterResult.error) throw parameterResult.error;
  const worker = workerResult.data;
  const contract = contractResult.data;
  if (!worker || !worker.activo) {
    throw new FiniquitoDataError("El trabajador no existe, está inactivo o no pertenece a esta empresa.");
  }
  if (!contract || contract.tipo_contrato === "honorarios") {
    throw new FiniquitoDataError("No se encontró un contrato vigente elegible para este trabajador.");
  }
  if (
    !parameterResult.data ||
    !Number.isFinite(Number(parameterResult.data.valor_uf)) ||
    Number(parameterResult.data.valor_uf) <= 0
  ) {
    throw new FiniquitoDataError(`Configura el valor UF de ${period} en Parámetros de remuneraciones.`);
  }

  const { data: approvedVacations, error: absencesError } = await supabase
    .from("solicitudes_ausencia")
    .select("fecha_inicio, fecha_fin, dias_habiles")
    .eq("empresa_id", empresaId)
    .eq("trabajador_id", input.trabajador_id)
    .eq("tipo", "vacaciones")
    .eq("estado", "aprobada")
    .lte("fecha_inicio", input.fecha_termino)
    .gte("fecha_fin", contract.fecha_inicio);
  if (absencesError) throw absencesError;

  const vacations = (approvedVacations ?? []).map((absence) => ({
      fecha_inicio: absence.fecha_inicio,
      fecha_fin: absence.fecha_fin,
      dias_habiles: Number(absence.dias_habiles),
    }));

  return {
    contrato: {
      fecha_inicio: contract.fecha_inicio,
      sueldo_base: Number(contract.sueldo_base),
      tipo_contrato: contract.tipo_contrato as ContractType,
    },
    trabajador: { vacaciones_aprobadas: vacations },
    fecha_termino: input.fecha_termino,
    causal_termino: input.causal_termino,
    aviso_previo_dado: input.aviso_previo_dado,
    dias_vacaciones_pendientes: input.dias_vacaciones_pendientes,
    base_calculo_mensual: input.base_calculo_mensual,
    valor_uf: Number(parameterResult.data.valor_uf),
    otros_haberes: input.otros_haberes,
    descuentos_afc_empleador: input.descuentos_afc_empleador,
    otros_descuentos: input.otros_descuentos,
  };
}
