import type { ContractType, TerminationCause } from "@/types/database";

export type FiniquitoCalculationInput = {
  contrato: {
    fecha_inicio: string;
    sueldo_base: number;
    tipo_contrato: ContractType;
  };
  trabajador: {
    vacaciones_aprobadas: readonly {
      fecha_inicio: string;
      fecha_fin: string;
      dias_habiles: number;
    }[];
  };
  fecha_termino: string;
  causal_termino: TerminationCause;
  aviso_previo_dado: boolean;
  dias_vacaciones_pendientes: number | null;
  base_calculo_mensual: number;
  valor_uf: number;
  otros_haberes: number;
  descuentos_afc_empleador: number;
  otros_descuentos: number;
};

export type FiniquitoCalculation = {
  anos_servicio: number;
  dias_vacaciones_pendientes: number;
  monto_vacaciones_proporcionales: number;
  monto_mes_aviso: number;
  monto_anos_servicio: number;
  otros_haberes: number;
  descuentos_afc_empleador: number;
  otros_descuentos: number;
  total_haberes: number;
  total_descuentos: number;
  total_finiquito: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const UF_INDEMNIFICATION_CAP = 90;
const MAX_YEARS_OF_SERVICE = 11;

export class FiniquitoCalculationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FiniquitoCalculationError";
  }
}

function parseDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new FiniquitoCalculationError("La fecha no es válida.");
  }
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new FiniquitoCalculationError("La fecha no es válida.");
  }
  return parsed;
}

function addMonths(date: Date, months: number) {
  const targetMonth = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    date.getUTCFullYear(),
    targetMonth,
    Math.min(date.getUTCDate(), lastDay),
  ));
}

function roundMoney(value: number) {
  return Math.round(value);
}

function roundDays(value: number) {
  return Math.round(value * 100) / 100;
}

function workingDaysBetween(start: Date, end: Date) {
  let count = 0;
  const current = new Date(start);
  while (current <= end) {
    const weekday = current.getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return count;
}

function approvedVacationDays(
  absences: FiniquitoCalculationInput["trabajador"]["vacaciones_aprobadas"],
  contractStart: Date,
  terminationDate: Date,
) {
  let total = 0;
  for (const absence of absences) {
    const absenceStart = parseDate(absence.fecha_inicio);
    const absenceEnd = parseDate(absence.fecha_fin);
    const start = absenceStart > contractStart ? absenceStart : contractStart;
    const end = absenceEnd < terminationDate ? absenceEnd : terminationDate;
    if (end < start) continue;

    if (start.getTime() === absenceStart.getTime() && end.getTime() === absenceEnd.getTime()) {
      total += Number(absence.dias_habiles);
    } else {
      total += workingDaysBetween(start, end);
    }
  }
  return total;
}

function calculateServiceYears(start: Date, end: Date) {
  let completedYears = end.getUTCFullYear() - start.getUTCFullYear();
  if (addMonths(start, completedYears * 12) > end) completedYears -= 1;
  const lastAnniversary = addMonths(start, completedYears * 12);
  const roundedYears = completedYears + (end > addMonths(lastAnniversary, 6) ? 1 : 0);
  return {
    roundedYears: Math.min(MAX_YEARS_OF_SERVICE, Math.max(0, roundedYears)),
    hasOneFullYear: completedYears >= 1,
  };
}

export function calculateFiniquito(input: FiniquitoCalculationInput): FiniquitoCalculation {
  const contractStart = parseDate(input.contrato.fecha_inicio);
  const terminationDate = parseDate(input.fecha_termino);
  if (terminationDate < contractStart) {
    throw new FiniquitoCalculationError("La fecha de término debe ser posterior al inicio del contrato.");
  }
  if (!Number.isFinite(input.valor_uf) || input.valor_uf <= 0) {
    throw new FiniquitoCalculationError("Configura un valor UF mayor a cero para el mes de término.");
  }
  if (!Number.isFinite(input.base_calculo_mensual) || input.base_calculo_mensual <= 0) {
    throw new FiniquitoCalculationError("La última remuneración mensual debe ser mayor a cero.");
  }
  if (input.otros_haberes < 0 || input.descuentos_afc_empleador < 0 || input.otros_descuentos < 0) {
    throw new FiniquitoCalculationError("Los ajustes manuales no pueden ser negativos.");
  }

  const service = calculateServiceYears(contractStart, terminationDate);
  const accruedVacationDays =
    ((terminationDate.getTime() - contractStart.getTime()) / DAY_MS + 1) * (1.25 / 30);
  const usedVacationDays = approvedVacationDays(
    input.trabajador.vacaciones_aprobadas,
    contractStart,
    terminationDate,
  );
  const vacationDays = roundDays(Math.max(
    0,
    input.dias_vacaciones_pendientes ??
      accruedVacationDays - usedVacationDays,
  ));
  const vacationPay = roundMoney((input.contrato.sueldo_base / 30) * vacationDays);
  const indemnificationBase = Math.min(
    input.base_calculo_mensual,
    UF_INDEMNIFICATION_CAP * input.valor_uf,
  );
  const isArticle161 = input.causal_termino === "necesidades_empresa_161_1";
  const servicePay =
    isArticle161 && service.hasOneFullYear
      ? roundMoney(indemnificationBase * service.roundedYears)
      : 0;
  const noticePay =
    isArticle161 && !input.aviso_previo_dado
      ? roundMoney(indemnificationBase)
      : 0;

  if (
    input.descuentos_afc_empleador > 0 &&
    (!isArticle161 || input.contrato.tipo_contrato !== "indefinido")
  ) {
    throw new FiniquitoCalculationError(
      "El descuento AFC del empleador solo se permite para causal Art. 161 y contrato indefinido.",
    );
  }

  const employerAfcDeduction = roundMoney(input.descuentos_afc_empleador);
  const otherEarnings = roundMoney(input.otros_haberes);
  const otherDeductions = roundMoney(input.otros_descuentos);
  const totalEarnings = vacationPay + noticePay + servicePay + otherEarnings;
  const totalDeductions = employerAfcDeduction + otherDeductions;
  if (totalDeductions > totalEarnings) {
    throw new FiniquitoCalculationError(
      "Los descuentos no pueden superar el total de haberes del finiquito.",
    );
  }

  return {
    anos_servicio: service.roundedYears,
    dias_vacaciones_pendientes: vacationDays,
    monto_vacaciones_proporcionales: vacationPay,
    monto_mes_aviso: noticePay,
    monto_anos_servicio: servicePay,
    otros_haberes: otherEarnings,
    descuentos_afc_empleador: employerAfcDeduction,
    otros_descuentos: otherDeductions,
    total_haberes: totalEarnings,
    total_descuentos: totalDeductions,
    total_finiquito: totalEarnings - totalDeductions,
  };
}
