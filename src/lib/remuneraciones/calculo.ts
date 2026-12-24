import type {
  AbsenceStatus,
  AbsenceType,
  AttendanceStatus,
  ContractType,
  RemunerationConceptType,
} from "@/types/database";

export type WorkerForPayroll = {
  afp: string | null;
  sistema_salud: "Fonasa" | "Isapre" | null;
  plan_isapre_uf: number;
};

export type ContractForPayroll = {
  tipo_contrato: ContractType;
  fecha_inicio: string;
  fecha_termino: string | null;
  sueldo_base: number;
  gratificacion_legal: boolean;
  horas_semanales: number;
};

export type AttendanceForPayroll = {
  fecha: string;
  estado: AttendanceStatus;
  horas_extras: number;
};

export type AbsenceForPayroll = {
  tipo: AbsenceType;
  estado: AbsenceStatus;
  fecha_inicio: string;
  fecha_fin: string;
  dias_habiles: number;
};

export type ParametersForPayroll = {
  periodo: string;
  sueldo_minimo: number | null;
  valor_uf: number | null;
  valor_utm: number | null;
  tope_imponible_afp_uf: number | null;
  tope_imponible_afc_uf: number | null;
  sis_porcentaje: number;
};

export type FixedConceptForPayroll = {
  id: string;
  nombre: string;
  tipo: RemunerationConceptType;
  monto_default: number;
  es_fijo: boolean;
  activo: boolean;
};

export type PayrollDetail = {
  concepto_id: string | null;
  descripcion: string;
  tipo: RemunerationConceptType;
  monto: number;
};

export type PayrollCalculation = {
  dias_trabajados: number;
  sueldo_base: number;
  horas_extras_cantidad: number;
  horas_extras_monto: number;
  gratificacion_legal: number;
  total_imponible: number;
  total_no_imponible: number;
  total_haberes: number;
  descuento_afp: number;
  descuento_salud: number;
  descuento_afc: number;
  impuesto_unico: number;
  otros_descuentos: number;
  total_descuentos: number;
  sueldo_liquido: number;
  detalles: PayrollDetail[];
  advertencias: string[];
};

// Comisión vigente desde octubre de 2026, según Circular 2423 de la SP.
const AFP_COMMISSION_RATES: Record<string, number> = {
  capital: 1.44,
  cuprum: 1.44,
  habitat: 1.27,
  modelo: 0.58,
  planvital: 1.16,
  provida: 1.45,
  uno: 0.46,
};

// Factores mensuales IUSC del SII para rentas dependientes; límites expresados en UTM.
const IUSC_MONTHLY_BRACKETS = [
  { upperUtm: 13.5, rate: 0, deductionUtm: 0 },
  { upperUtm: 30, rate: 0.04, deductionUtm: 0.54 },
  { upperUtm: 50, rate: 0.08, deductionUtm: 1.74 },
  { upperUtm: 70, rate: 0.135, deductionUtm: 4.49 },
  { upperUtm: 90, rate: 0.23, deductionUtm: 11.14 },
  { upperUtm: 120, rate: 0.304, deductionUtm: 17.8 },
  { upperUtm: 310, rate: 0.35, deductionUtm: 23.32 },
  { upperUtm: Number.POSITIVE_INFINITY, rate: 0.4, deductionUtm: 38.82 },
];

function roundMoney(value: number) {
  return Math.round(value);
}

function roundDays(value: number) {
  return Math.round(value * 100) / 100;
}

function daysInPeriod(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dateRange(start: string, end: string) {
  const dates: string[] = [];
  const current = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (current <= last) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

function isWeekday(date: string) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

function monthlyCommissionRate(afp: string | null, period: string) {
  if (!afp) return null;
  const normalized = afp.toLocaleLowerCase("es-CL");
  const rate = AFP_COMMISSION_RATES[normalized];
  if (rate === undefined) return null;
  if (normalized === "uno" && period < "2026-10") return 0.49;
  return rate;
}

function calculateIusc(taxableIncome: number, utm: number) {
  if (taxableIncome <= 0 || utm <= 0) return 0;
  const incomeInUtm = taxableIncome / utm;
  const bracket = IUSC_MONTHLY_BRACKETS.find((item) => incomeInUtm <= item.upperUtm);
  if (!bracket || bracket.rate === 0) return 0;
  return Math.max(0, roundMoney(taxableIncome * bracket.rate - bracket.deductionUtm * utm));
}

function requiredPositive(value: number | null, label: string): number {
  if (value === null || !Number.isFinite(value) || value <= 0) {
    throw new Error(`Falta configurar ${label} para el período.`);
  }
  return value;
}

export function calculatePayroll(
  trabajador: WorkerForPayroll,
  contrato: ContractForPayroll,
  asistenciasDelMes: readonly AttendanceForPayroll[],
  ausenciasDelMes: readonly AbsenceForPayroll[],
  parametrosMes: ParametersForPayroll,
  conceptosFijos: readonly FixedConceptForPayroll[],
): PayrollCalculation {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(parametrosMes.periodo)) {
    throw new Error("El período de remuneraciones no es válido.");
  }

  const minimumWage = requiredPositive(parametrosMes.sueldo_minimo, "el sueldo mínimo");
  const uf = requiredPositive(parametrosMes.valor_uf, "el valor de la UF");
  const utm = requiredPositive(parametrosMes.valor_utm, "el valor de la UTM");
  const afpCapUf = requiredPositive(parametrosMes.tope_imponible_afp_uf, "el tope imponible AFP");
  const afcCapUf = requiredPositive(parametrosMes.tope_imponible_afc_uf, "el tope imponible AFC");
  const monthStart = `${parametrosMes.periodo}-01`;
  const monthEnd = `${parametrosMes.periodo}-${String(daysInPeriod(parametrosMes.periodo)).padStart(2, "0")}`;
  const monthDays = daysInPeriod(parametrosMes.periodo);
  const contractStart = contrato.fecha_inicio > monthStart ? contrato.fecha_inicio : monthStart;
  const contractEndValue = contrato.fecha_termino ?? monthEnd;
  const contractEnd = contractEndValue < monthEnd ? contractEndValue : monthEnd;
  const eligibleCalendarDays =
    contractEnd < contractStart ? 0 : dateRange(contractStart, contractEnd).length;
  const eligibleDays = (eligibleCalendarDays * 30) / monthDays;

  const unpaidAbsenceDates = new Set(
    asistenciasDelMes
      .filter((record) => record.estado === "ausente" || record.estado === "licencia")
      .map((record) => record.fecha)
      .filter(
        (date) =>
          date >= monthStart &&
          date <= monthEnd &&
          date >= contractStart &&
          date <= contractEnd,
      ),
  );
  const unpaidAbsenceTypes = new Set<AbsenceType>(["licencia_medica", "permiso_sin_goce"]);
  const approvedAbsences = [...ausenciasDelMes]
    .filter((absence) => absence.estado === "aprobada" && unpaidAbsenceTypes.has(absence.tipo))
    .sort((left, right) => left.fecha_inicio.localeCompare(right.fecha_inicio));
  const attendanceAbsenceDays = unpaidAbsenceDates.size;
  let requestAbsenceDays = 0;

  for (const absence of approvedAbsences) {
    const overlapStart = absence.fecha_inicio > monthStart ? absence.fecha_inicio : monthStart;
    const overlapEnd = absence.fecha_fin < monthEnd ? absence.fecha_fin : monthEnd;
    const applicableStart = overlapStart > contractStart ? overlapStart : contractStart;
    const applicableEnd = overlapEnd < contractEnd ? overlapEnd : contractEnd;
    if (applicableEnd < applicableStart) continue;

    const overlappingWeekdays = dateRange(applicableStart, applicableEnd).filter(isWeekday);
    const matchingAttendanceDays = overlappingWeekdays.filter((date) => unpaidAbsenceDates.has(date)).length;
    const isEntireAbsenceInMonth =
      absence.fecha_inicio >= monthStart &&
      absence.fecha_fin <= monthEnd &&
      absence.fecha_inicio >= contractStart &&
      absence.fecha_fin <= contractEnd;
    const daysForRequest = isEntireAbsenceInMonth
      ? Math.max(0, Number(absence.dias_habiles))
      : overlappingWeekdays.length;
    requestAbsenceDays += Math.max(0, daysForRequest - matchingAttendanceDays);
    for (const date of overlappingWeekdays) unpaidAbsenceDates.add(date);
  }

  const uniqueAbsenceDays = attendanceAbsenceDays + requestAbsenceDays;
  const daysWorked = roundDays(Math.max(0, Math.min(30, eligibleDays - (uniqueAbsenceDays * 30) / monthDays)));
  const baseSalary = roundMoney((Number(contrato.sueldo_base) / 30) * daysWorked);
  const overtimeHours = Math.round(
    asistenciasDelMes
      .filter((record) => record.fecha >= contractStart && record.fecha <= contractEnd)
      .reduce(
      (total, record) => total + Math.max(0, Number(record.horas_extras) || 0),
      0,
      ) * 100,
  ) / 100;
  const hourlyRate =
    contrato.horas_semanales > 0
      ? (Number(contrato.sueldo_base) * 7) / (30 * contrato.horas_semanales)
      : 0;
  const overtimeAmount = roundMoney(hourlyRate * 1.5 * overtimeHours);
  const details: PayrollDetail[] = [];
  const warnings: string[] = [];

  function addDetail(
    descripcion: string,
    tipo: RemunerationConceptType,
    monto: number,
    conceptoId: string | null = null,
  ) {
    const amount = roundMoney(monto);
    if (amount !== 0) details.push({ concepto_id: conceptoId, descripcion, tipo, monto: amount });
  }

  addDetail("Sueldo base proporcional", "haber_imponible", baseSalary);
  addDetail("Horas extraordinarias (recargo 50%)", "haber_imponible", overtimeAmount);

  const fixedConcepts = conceptosFijos.filter((concept) => concept.es_fijo && concept.activo);
  let fixedTaxable = 0;
  let totalNonTaxable = 0;
  let otherDeductions = 0;
  for (const concept of fixedConcepts) {
    const amount = roundMoney(Number(concept.monto_default) || 0);
    addDetail(concept.nombre, concept.tipo, amount, concept.id);
    if (concept.tipo === "haber_imponible") fixedTaxable += amount;
    else if (concept.tipo === "haber_no_imponible") totalNonTaxable += amount;
    else otherDeductions += amount;
  }

  const taxableBeforeGratification = baseSalary + overtimeAmount + fixedTaxable;
  const legalGratification = contrato.gratificacion_legal
    ? roundMoney(
        Math.min(
          taxableBeforeGratification * 0.25,
          (4.75 * minimumWage) / 12,
        ),
      )
    : 0;
  addDetail("Gratificación legal", "haber_imponible", legalGratification);
  const taxableIncome = taxableBeforeGratification + legalGratification;
  const afpBase = Math.min(taxableIncome, afpCapUf * uf);
  const compulsoryPension = roundMoney(afpBase * 0.1);
  const commissionRate = monthlyCommissionRate(trabajador.afp, parametrosMes.periodo);
  const afpCommission = commissionRate === null ? 0 : roundMoney(afpBase * (commissionRate / 100));
  const afpDeduction = compulsoryPension + afpCommission;
  if (trabajador.afp && commissionRate === null) {
    warnings.push("No se reconoció la AFP de la ficha; la comisión AFP no se calculó.");
  } else if (!trabajador.afp) {
    warnings.push("La ficha no tiene AFP; la comisión AFP no se calculó.");
  }
  addDetail("Cotización obligatoria AFP (10%)", "descuento_legal", compulsoryPension);
  if (afpCommission) {
    addDetail(`Comisión AFP (${commissionRate}%)`, "descuento_legal", afpCommission);
  }

  const legalHealthContribution = roundMoney(afpBase * 0.07);
  const healthPlanAmount =
    trabajador.sistema_salud === "Isapre"
      ? roundMoney(Math.max(0, Number(trabajador.plan_isapre_uf) || 0) * uf)
      : 0;
  const healthDeduction =
    trabajador.sistema_salud === "Isapre"
      ? Math.max(legalHealthContribution, healthPlanAmount)
      : legalHealthContribution;
  addDetail(
    trabajador.sistema_salud === "Isapre" && healthPlanAmount > legalHealthContribution
      ? "Cotización de salud según plan Isapre"
      : "Cotización de salud (7%)",
    "descuento_legal",
    healthDeduction,
  );
  if (!trabajador.sistema_salud) {
    warnings.push("No hay sistema de salud en la ficha; se aplicó la cotización legal de 7%.");
  }

  const afcBase = Math.min(taxableIncome, afcCapUf * uf);
  const afcDeduction =
    contrato.tipo_contrato === "indefinido" ? roundMoney(afcBase * 0.006) : 0;
  addDetail("Seguro de cesantía trabajador (0,6%)", "descuento_legal", afcDeduction);

  const taxableForTax =
    taxableIncome - afpDeduction - healthDeduction - afcDeduction;
  const uniqueTax = calculateIusc(taxableForTax, utm);
  addDetail("Impuesto único de segunda categoría", "descuento_legal", uniqueTax);

  const totalEarnings = taxableIncome + totalNonTaxable;
  const totalDeductions = afpDeduction + healthDeduction + afcDeduction + uniqueTax + otherDeductions;
  const netPay = totalEarnings - totalDeductions;

  return {
    dias_trabajados: daysWorked,
    sueldo_base: baseSalary,
    horas_extras_cantidad: overtimeHours,
    horas_extras_monto: overtimeAmount,
    gratificacion_legal: legalGratification,
    total_imponible: taxableIncome,
    total_no_imponible: totalNonTaxable,
    total_haberes: totalEarnings,
    descuento_afp: afpDeduction,
    descuento_salud: healthDeduction,
    descuento_afc: afcDeduction,
    impuesto_unico: uniqueTax,
    otros_descuentos: otherDeductions,
    total_descuentos: totalDeductions,
    sueldo_liquido: netPay,
    detalles: details,
    advertencias: warnings,
  };
}

export function applyPayrollAdjustments(
  calculation: PayrollCalculation,
  adjustments: readonly PayrollDetail[],
  parameters: ParametersForPayroll,
  worker: WorkerForPayroll,
  contract: ContractForPayroll,
) {
  const systemDeductionDescriptions = new Set([
    "Cotización obligatoria AFP (10%)",
    "Cotización de salud (7%)",
    "Cotización de salud según plan Isapre",
    "Seguro de cesantía trabajador (0,6%)",
    "Impuesto único de segunda categoría",
  ]);
  const retainedDetails = calculation.detalles.filter(
    (item) =>
      !item.descripcion.startsWith("Ajuste: ") &&
      (item.concepto_id !== null || !systemDeductionDescriptions.has(item.descripcion)),
  );
  const adjustmentTaxable = adjustments
    .filter((item) => item.tipo === "haber_imponible")
    .reduce((sum, item) => sum + Number(item.monto), 0);
  const adjustmentNonTaxable = adjustments
    .filter((item) => item.tipo === "haber_no_imponible")
    .reduce((sum, item) => sum + Number(item.monto), 0);
  const adjustmentDeductions = adjustments
    .filter((item) => item.tipo === "descuento_legal" || item.tipo === "descuento_otro")
    .reduce((sum, item) => sum + Number(item.monto), 0);
  const taxableIncome = calculation.total_imponible + adjustmentTaxable;
  const afpCap = requiredPositive(parameters.tope_imponible_afp_uf, "el tope imponible AFP");
  const afcCap = requiredPositive(parameters.tope_imponible_afc_uf, "el tope imponible AFC");
  const uf = requiredPositive(parameters.valor_uf, "el valor de la UF");
  const utm = requiredPositive(parameters.valor_utm, "el valor de la UTM");
  const cappedAfpBase = Math.min(taxableIncome, afpCap * uf);
  const commissionRate = monthlyCommissionRate(worker.afp, parameters.periodo);
  const pension = roundMoney(cappedAfpBase * 0.1);
  const commission =
    commissionRate === null ? 0 : roundMoney(cappedAfpBase * (commissionRate / 100));
  const afpDeduction = pension + commission;
  const pensionDetails: PayrollDetail[] = [];
  if (pension) {
    pensionDetails.push({
      concepto_id: null,
      descripcion: "Cotización obligatoria AFP (10%)",
      tipo: "descuento_legal",
      monto: pension,
    });
  }
  if (commission) {
    pensionDetails.push({
      concepto_id: null,
      descripcion: `Comisión AFP (${commissionRate}%)`,
      tipo: "descuento_legal",
      monto: commission,
    });
  }
  const healthBase = roundMoney(cappedAfpBase * 0.07);
  const healthDeduction =
    worker.sistema_salud === "Isapre"
      ? Math.max(healthBase, roundMoney(Math.max(0, worker.plan_isapre_uf) * uf))
      : healthBase;
  const healthDetail: PayrollDetail | null = healthDeduction
    ? {
        concepto_id: null,
        descripcion:
          worker.sistema_salud === "Isapre" &&
          healthDeduction > healthBase
            ? "Cotización de salud según plan Isapre"
            : "Cotización de salud (7%)",
        tipo: "descuento_legal",
        monto: healthDeduction,
      }
    : null;
  const cappedAfcBase = Math.min(taxableIncome, afcCap * uf);
  const afcDeduction =
    contract.tipo_contrato === "indefinido" ? roundMoney(cappedAfcBase * 0.006) : 0;
  const afcDetail: PayrollDetail | null = afcDeduction
    ? {
        concepto_id: null,
        descripcion: "Seguro de cesantía trabajador (0,6%)",
        tipo: "descuento_legal",
        monto: afcDeduction,
      }
    : null;
  const uniqueTax = calculateIusc(
    taxableIncome - afpDeduction - healthDeduction - afcDeduction,
    utm,
  );
  const taxDetail: PayrollDetail | null = uniqueTax
    ? {
        concepto_id: null,
        descripcion: "Impuesto único de segunda categoría",
        tipo: "descuento_legal",
        monto: uniqueTax,
      }
    : null;
  const totalNonTaxable = calculation.total_no_imponible + adjustmentNonTaxable;
  const totalEarnings = taxableIncome + totalNonTaxable;
  const totalDeductions =
    afpDeduction + healthDeduction + afcDeduction + uniqueTax + calculation.otros_descuentos + adjustmentDeductions;

  return {
    ...calculation,
    detalles: [
      ...retainedDetails,
      ...adjustments,
      ...pensionDetails,
      ...(healthDetail ? [healthDetail] : []),
      ...(afcDetail ? [afcDetail] : []),
      ...(taxDetail ? [taxDetail] : []),
    ],
    total_imponible: taxableIncome,
    total_no_imponible: totalNonTaxable,
    total_haberes: totalEarnings,
    descuento_afp: afpDeduction,
    descuento_salud: healthDeduction,
    descuento_afc: afcDeduction,
    impuesto_unico: uniqueTax,
    otros_descuentos: calculation.otros_descuentos + adjustmentDeductions,
    total_descuentos: totalDeductions,
    sueldo_liquido: totalEarnings - totalDeductions,
  };
}
