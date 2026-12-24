import { toCsv } from "@/lib/reportes/csv";
import type { ReportRecord } from "@/lib/reportes/types";

type DepartmentTotal = {
  workers: number;
  overtimeHours: number;
  baseSalary: number;
  overtimeAmount: number;
  gratification: number;
  earnings: number;
  deductions: number;
  net: number;
};

function newTotal(): DepartmentTotal {
  return {
    workers: 0,
    overtimeHours: 0,
    baseSalary: 0,
    overtimeAmount: 0,
    gratification: 0,
    earnings: 0,
    deductions: 0,
    net: 0,
  };
}

function addRecord(total: DepartmentTotal, record: ReportRecord) {
  total.workers += 1;
  total.overtimeHours += record.horas_extras_cantidad;
  total.baseSalary += record.sueldo_base;
  total.overtimeAmount += record.horas_extras_monto;
  total.gratification += record.gratificacion_legal;
  total.earnings += record.total_haberes;
  total.deductions += record.total_descuentos;
  total.net += record.sueldo_liquido;
}

export function generateNominaCsv(records: readonly ReportRecord[]) {
  const grouped = new Map<string, DepartmentTotal>();
  const companyTotal = newTotal();
  const rows: unknown[][] = [[
    "Tipo_Registro",
    "Periodo",
    "Departamento",
    "Trabajador",
    "RUT",
    "Cantidad_Trabajadores",
    "Sueldo_Base",
    "Horas_Extras",
    "Monto_Horas_Extras",
    "Gratificacion_Legal",
    "Total_Haberes",
    "Total_Descuentos",
    "Sueldo_Liquido",
  ]];

  const sortedRecords = [...records].sort((left, right) =>
    left.departamento.localeCompare(right.departamento, "es-CL") ||
    (left.trabajador.apellido_paterno ?? "").localeCompare(
      right.trabajador.apellido_paterno ?? "",
      "es-CL",
    ) ||
    (left.trabajador.nombres ?? "").localeCompare(right.trabajador.nombres ?? "", "es-CL"),
  );

  for (const record of sortedRecords) {
    const name = [
      record.trabajador.nombres,
      record.trabajador.apellido_paterno,
      record.trabajador.apellido_materno,
    ].filter(Boolean).join(" ");
    const departmentTotal = grouped.get(record.departamento) ?? newTotal();
    addRecord(departmentTotal, record);
    grouped.set(record.departamento, departmentTotal);
    addRecord(companyTotal, record);
    rows.push([
      "TRABAJADOR",
      record.periodo,
      record.departamento,
      name,
      record.trabajador.rut,
      "",
      record.sueldo_base,
      record.horas_extras_cantidad,
      record.horas_extras_monto,
      record.gratificacion_legal,
      record.total_haberes,
      record.total_descuentos,
      record.sueldo_liquido,
    ]);
  }

  for (const [department, total] of [...grouped.entries()].sort(([left], [right]) =>
    left.localeCompare(right, "es-CL"),
  )) {
    rows.push([
      "TOTAL_DEPARTAMENTO",
      records[0]?.periodo ?? "",
      department,
      "",
      "",
      total.workers,
      total.baseSalary,
      total.overtimeHours,
      total.overtimeAmount,
      total.gratification,
      total.earnings,
      total.deductions,
      total.net,
    ]);
  }
  if (records.length) {
    rows.push([
      "TOTAL_EMPRESA",
      records[0].periodo,
      "",
      "",
      "",
      companyTotal.workers,
      companyTotal.baseSalary,
      companyTotal.overtimeHours,
      companyTotal.overtimeAmount,
      companyTotal.gratification,
      companyTotal.earnings,
      companyTotal.deductions,
      companyTotal.net,
    ]);
  }
  return toCsv(rows);
}
