import { z } from "zod";

export const absenceTypes = [
  "vacaciones",
  "licencia_medica",
  "permiso_con_goce",
  "permiso_sin_goce",
  "dia_administrativo",
] as const;

export const absenceStatuses = [
  "pendiente",
  "aprobada",
  "rechazada",
  "cancelada",
] as const;

export const absenceRequestSchema = z
  .object({
    trabajador_id: z.uuid("Selecciona un trabajador válido."),
    tipo: z.enum(absenceTypes, { error: "Selecciona un tipo de ausencia." }),
    fecha_inicio: z.iso.date("Selecciona una fecha de inicio válida."),
    fecha_fin: z.iso.date("Selecciona una fecha de término válida."),
    dias_habiles: z.coerce
      .number({ error: "Ingresa los días hábiles." })
      .finite()
      .min(0.01, "Los días hábiles deben ser mayores que cero.")
      .max(500, "Los días hábiles no pueden superar 500."),
    motivo: z.string().trim().max(1000, "El motivo no puede superar 1.000 caracteres."),
  })
  .refine((value) => value.fecha_fin >= value.fecha_inicio, {
    path: ["fecha_fin"],
    message: "La fecha de término debe ser igual o posterior al inicio.",
  });

export const absenceResolutionSchema = z.object({
  id: z.uuid("La solicitud no es válida."),
  decision: z.enum(["aprobada", "rechazada"]),
  observacion_admin: z
    .string()
    .trim()
    .max(1000, "La observación no puede superar 1.000 caracteres."),
  sincronizar_asistencia: z.boolean(),
});

export const cancelAbsenceSchema = z.object({
  id: z.uuid("La solicitud no es válida."),
});

export type AbsenceTypeValue = (typeof absenceTypes)[number];

export function calculateWorkingDays(start: string, end: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start) {
    return 0;
  }

  const date = new Date(`${start}T00:00:00Z`);
  const lastDate = new Date(`${end}T00:00:00Z`);
  let days = 0;
  while (date <= lastDate) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) days += 1;
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return days;
}
