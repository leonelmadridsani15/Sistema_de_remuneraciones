import { toCsv } from "@/lib/reportes/csv";
import { formatRut } from "@/lib/reportes/rut";
import type { ReportRecord } from "@/lib/reportes/types";

function otherTaxableEarnings(record: ReportRecord) {
  return Math.max(
    0,
    record.total_imponible -
      record.sueldo_base -
      record.horas_extras_monto -
      record.gratificacion_legal,
  );
}

export function generateLreCsv(records: readonly ReportRecord[]) {
  const header = [
    "Periodo",
    "RUT_Trabajador",
    "Dias_Trabajados",
    "Tipo_Contrato",
    "Sueldo_Base",
    "Horas_Extras_Cantidad",
    "Horas_Extras_Monto",
    "Gratificacion_Legal",
    "Otros_Haberes_Imponibles",
    "Haberes_No_Imponibles",
    "Total_Haberes",
    "Descuento_AFP",
    "Descuento_Salud",
    "Descuento_AFC",
    "Impuesto_Unico",
    "Otros_Descuentos",
    "Total_Descuentos",
    "Sueldo_Liquido",
  ];
  const rows = records.map((record) => {
    const rut = formatRut(record.trabajador.rut);
    return [
      record.periodo,
      rut,
      record.dias_trabajados,
      record.contrato?.tipo_contrato ?? "",
      record.sueldo_base,
      record.horas_extras_cantidad,
      record.horas_extras_monto,
      record.gratificacion_legal,
      otherTaxableEarnings(record),
      record.total_no_imponible,
      record.total_haberes,
      record.descuento_afp,
      record.descuento_salud,
      record.descuento_afc,
      record.impuesto_unico,
      record.otros_descuentos,
      record.total_descuentos,
      record.sueldo_liquido,
    ];
  });
  return toCsv([header, ...rows], ";");
}
