import { ReportDataError } from "@/lib/reportes/errors";
import { toCsv } from "@/lib/reportes/csv";
import { splitRut } from "@/lib/reportes/rut";
import type { PayrollReportData, ReportRecord } from "@/lib/reportes/types";

const afpCodes: Record<string, string> = {
  capital: "33",
  cuprum: "03",
  habitat: "05",
  modelo: "34",
  planvital: "29",
  provida: "08",
  uno: "35",
};

function afpCode(afp: string | null) {
  if (!afp) return "";
  return afpCodes[afp.toLocaleLowerCase("es-CL")] ?? "";
}

function positiveParameter(value: number | null, label: string) {
  if (value === null || !Number.isFinite(value) || value <= 0) {
    throw new ReportDataError(`Falta configurar ${label} para el período.`);
  }
  return value;
}

function previredRow(record: ReportRecord, report: PayrollReportData) {
  const parameters = report.parametros;
  if (!parameters) {
    throw new ReportDataError(`Faltan parámetros previsionales configurados para ${record.periodo}.`);
  }
  const uf = positiveParameter(parameters.valor_uf, "el valor de la UF");
  const afpCapUf = positiveParameter(parameters.tope_imponible_afp_uf, "el tope AFP");
  const afcCapUf = positiveParameter(parameters.tope_imponible_afc_uf, "el tope AFC");
  if (!Number.isFinite(parameters.sis_porcentaje) || parameters.sis_porcentaje < 0) {
    throw new ReportDataError(`El porcentaje SIS configurado para ${record.periodo} no es válido.`);
  }
  const rut = splitRut(record.trabajador.rut);
  const afp = record.trabajador.afp ?? "";
  const afpCodeValue = afpCode(afp);
  if (!afp || !afpCodeValue) {
    throw new ReportDataError(`Completa una AFP reconocida para el RUT ${record.trabajador.rut}.`);
  }
  if (!record.trabajador.sistema_salud) {
    throw new ReportDataError(`Completa el sistema de salud para el RUT ${record.trabajador.rut}.`);
  }
  if (record.trabajador.sistema_salud === "Isapre" && !record.trabajador.isapre_nombre) {
    throw new ReportDataError(`Completa la Isapre para el RUT ${record.trabajador.rut}.`);
  }
  const afpIncome = Math.min(
    record.total_imponible,
    afpCapUf * uf,
  );
  const afcIncome = Math.min(
    record.total_imponible,
    afcCapUf * uf,
  );
  const sisBase = afpIncome;
  const sisReferential = Math.round(sisBase * parameters.sis_porcentaje / 100);
  const names = [
    record.trabajador.nombres,
    record.trabajador.apellido_paterno,
    record.trabajador.apellido_materno,
  ];

  return [
    record.periodo,
    rut.number,
    rut.verifier,
    names[1] ?? "",
    names[2] ?? "",
    names[0] ?? "",
    record.dias_trabajados,
    afpIncome,
    afpCodeValue,
    afp,
    afpIncome,
    record.trabajador.sistema_salud === "Isapre"
      ? record.trabajador.isapre_nombre
      : record.trabajador.sistema_salud,
    record.descuento_salud,
    afcIncome,
    record.descuento_afc,
    record.descuento_afp + record.descuento_salud + record.descuento_afc,
    parameters.sis_porcentaje,
    sisReferential,
  ];
}

export function generatePreviredCsv(report: PayrollReportData) {
  const header = [
    "Periodo",
    "RUT",
    "DV",
    "Apellido_Paterno",
    "Apellido_Materno",
    "Nombres",
    "Dias_Trabajados",
    "Renta_Imponible_AFP",
    "Codigo_AFP_Previred",
    "Nombre_AFP",
    "Renta_Imponible_Salud",
    "Institucion_Salud",
    "Monto_Salud",
    "Renta_Imponible_AFC",
    "Monto_AFC_Trabajador",
    "Total_Cotizaciones_Trabajador",
    "SIS_Porcentaje_Referencial",
    "SIS_Monto_Referencial_Empleador",
  ];
  return toCsv([
    header,
    ...report.liquidaciones.map((record) => previredRow(record, report)),
  ]);
}
