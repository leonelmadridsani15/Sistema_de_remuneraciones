import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  AbsenceForPayroll,
  AttendanceForPayroll,
  ContractForPayroll,
  FixedConceptForPayroll,
  ParametersForPayroll,
  WorkerForPayroll,
} from "@/lib/remuneraciones/calculo";

export type PayrollWorkerInput = {
  id: string;
  rut: string;
  nombre: string;
  trabajador: WorkerForPayroll;
  contratoId: string;
  contrato: ContractForPayroll;
  asistencias: AttendanceForPayroll[];
  ausencias: AbsenceForPayroll[];
};

export type PayrollInputs = {
  parametros: ParametersForPayroll | null;
  conceptosFijos: FixedConceptForPayroll[];
  trabajadores: PayrollWorkerInput[];
};

export async function loadPayrollInputs(
  companyId: string,
  periodo: string,
  workerId?: string,
  includeInactive = false,
  includeFinishedContracts = false,
): Promise<PayrollInputs> {
  const [year, month] = periodo.split("-").map(Number);
  const monthStart = `${periodo}-01`;
  const monthEnd = `${periodo}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;
  const supabase = await createClient();

  let workersQuery = supabase
    .from("trabajadores")
    .select("id, rut, nombres, apellido_paterno, apellido_materno, afp, sistema_salud, plan_isapre_uf")
    .eq("empresa_id", companyId)
    .order("apellido_paterno", { ascending: true });
  let contractsQuery = supabase
    .from("contratos")
    .select("id, trabajador_id, tipo_contrato, fecha_inicio, fecha_termino, sueldo_base, gratificacion_legal, horas_semanales")
    .eq("empresa_id", companyId)
    .lte("fecha_inicio", monthEnd)
    .or(`fecha_termino.is.null,fecha_termino.gte.${monthStart}`)
    .order("fecha_inicio", { ascending: false });
  let attendanceQuery = supabase
    .from("asistencias")
    .select("trabajador_id, fecha, estado, horas_extras")
    .eq("empresa_id", companyId)
    .gte("fecha", monthStart)
    .lte("fecha", monthEnd);
  let absencesQuery = supabase
    .from("solicitudes_ausencia")
    .select("trabajador_id, tipo, estado, fecha_inicio, fecha_fin, dias_habiles")
    .eq("empresa_id", companyId)
    .eq("estado", "aprobada")
    .lte("fecha_inicio", monthEnd)
    .gte("fecha_fin", monthStart);
  if (!includeInactive) workersQuery = workersQuery.eq("activo", true);
  contractsQuery = includeFinishedContracts
    ? contractsQuery.in("estado", ["vigente", "finalizado"])
    : contractsQuery.eq("estado", "vigente");
  if (workerId) {
    workersQuery = workersQuery.eq("id", workerId);
    contractsQuery = contractsQuery.eq("trabajador_id", workerId);
    attendanceQuery = attendanceQuery.eq("trabajador_id", workerId);
    absencesQuery = absencesQuery.eq("trabajador_id", workerId);
  }

  const [
    workersResult,
    contractsResult,
    attendanceResult,
    absencesResult,
    parametersResult,
    conceptsResult,
  ] = await Promise.all([
    workersQuery,
    contractsQuery,
    attendanceQuery,
    absencesQuery,
    supabase
      .from("parametros_previsionales")
      .select("periodo, sueldo_minimo, valor_uf, valor_utm, tope_imponible_afp_uf, tope_imponible_afc_uf, sis_porcentaje")
      .eq("empresa_id", companyId)
      .eq("periodo", periodo)
      .maybeSingle(),
    supabase
      .from("conceptos_remuneracion")
      .select("id, nombre, tipo, monto_default, es_fijo, activo")
      .eq("empresa_id", companyId)
      .eq("es_fijo", true)
      .eq("activo", true),
  ]);

  if (workersResult.error) throw workersResult.error;
  if (contractsResult.error) throw contractsResult.error;
  if (attendanceResult.error) throw attendanceResult.error;
  if (absencesResult.error) throw absencesResult.error;
  if (parametersResult.error) throw parametersResult.error;
  if (conceptsResult.error) throw conceptsResult.error;

  const workerById = new Map((workersResult.data ?? []).map((worker) => [worker.id, worker]));
  const contractByWorker = new Map<string, (typeof contractsResult.data)[number]>();
  for (const contract of contractsResult.data ?? []) {
    if (workerById.has(contract.trabajador_id) && !contractByWorker.has(contract.trabajador_id)) {
      contractByWorker.set(contract.trabajador_id, contract);
    }
  }

  const attendanceByWorker = new Map<string, AttendanceForPayroll[]>();
  for (const record of attendanceResult.data ?? []) {
    const records = attendanceByWorker.get(record.trabajador_id) ?? [];
    records.push({
      fecha: record.fecha,
      estado: record.estado,
      horas_extras: Number(record.horas_extras ?? 0),
    });
    attendanceByWorker.set(record.trabajador_id, records);
  }

  const absencesByWorker = new Map<string, AbsenceForPayroll[]>();
  for (const absence of absencesResult.data ?? []) {
    const records = absencesByWorker.get(absence.trabajador_id) ?? [];
    records.push({
      tipo: absence.tipo,
      estado: absence.estado,
      fecha_inicio: absence.fecha_inicio,
      fecha_fin: absence.fecha_fin,
      dias_habiles: Number(absence.dias_habiles),
    });
    absencesByWorker.set(absence.trabajador_id, records);
  }

  const trabajadores: PayrollWorkerInput[] = [];
  for (const worker of workersResult.data ?? []) {
    const contract = contractByWorker.get(worker.id);
    if (!contract) continue;
    trabajadores.push({
      id: worker.id,
      rut: worker.rut,
      nombre: [worker.nombres, worker.apellido_paterno, worker.apellido_materno]
        .filter(Boolean)
        .join(" "),
      trabajador: {
        afp: worker.afp,
        sistema_salud: worker.sistema_salud,
        plan_isapre_uf: Number(worker.plan_isapre_uf ?? 0),
      },
      contratoId: contract.id,
      contrato: {
        tipo_contrato: contract.tipo_contrato,
        fecha_inicio: contract.fecha_inicio,
        fecha_termino: contract.fecha_termino,
        sueldo_base: Number(contract.sueldo_base),
        gratificacion_legal: contract.gratificacion_legal,
        horas_semanales: contract.horas_semanales,
      },
      asistencias: attendanceByWorker.get(worker.id) ?? [],
      ausencias: absencesByWorker.get(worker.id) ?? [],
    });
  }

  const parametros = parametersResult.data
    ? {
        ...parametersResult.data,
        sueldo_minimo:
          parametersResult.data.sueldo_minimo === null
            ? null
            : Number(parametersResult.data.sueldo_minimo),
        valor_uf:
          parametersResult.data.valor_uf === null ? null : Number(parametersResult.data.valor_uf),
        valor_utm:
          parametersResult.data.valor_utm === null ? null : Number(parametersResult.data.valor_utm),
        tope_imponible_afp_uf:
          parametersResult.data.tope_imponible_afp_uf === null
            ? null
            : Number(parametersResult.data.tope_imponible_afp_uf),
        tope_imponible_afc_uf:
          parametersResult.data.tope_imponible_afc_uf === null
            ? null
            : Number(parametersResult.data.tope_imponible_afc_uf),
        sis_porcentaje: Number(parametersResult.data.sis_porcentaje),
      }
    : null;

  return {
    parametros,
    conceptosFijos: (conceptsResult.data ?? []).map((concept) => ({
      ...concept,
      monto_default: Number(concept.monto_default),
    })),
    trabajadores,
  };
}
