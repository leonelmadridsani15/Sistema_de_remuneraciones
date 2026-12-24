import { ReportDataError } from "@/lib/reportes/errors";

export function splitRut(rut: string) {
  const normalized = rut.replace(/[.\-\s]/g, "").toUpperCase();
  const match = /^(\d{1,8})([0-9K])$/.exec(normalized);
  if (!match) throw new ReportDataError(`El RUT ${rut} no tiene un formato exportable.`);
  return { number: match[1], verifier: match[2] };
}

export function formatRut(rut: string) {
  const { number, verifier } = splitRut(rut);
  return `${number}-${verifier}`;
}
