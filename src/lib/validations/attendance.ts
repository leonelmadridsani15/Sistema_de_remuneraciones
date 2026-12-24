import { z } from "zod";

export const attendanceStatuses = [
  "presente",
  "ausente",
  "atraso",
  "licencia",
  "vacaciones",
  "permiso",
] as const;

const timeValue = z
  .union([
    z.literal(""),
    z
      .string()
      .regex(/^\d{2}:\d{2}$/, "Ingresa una hora válida.")
      .refine((value) => {
        const [hour, minute] = value.split(":").map(Number);
        return hour <= 23 && minute <= 59;
      }, "Ingresa una hora válida."),
  ])
  .transform((value) => value || null);
const clockTime = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Ingresa una hora válida.")
  .refine((value) => {
    const [hour, minute] = value.split(":").map(Number);
    return hour <= 23 && minute <= 59;
  }, "Ingresa una hora válida.");

export const shiftSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  nombre: z.string().trim().min(2, "Ingresa un nombre de turno.").max(100),
  hora_entrada: clockTime,
  hora_salida: clockTime,
  minutos_colacion: z.coerce
    .number({ error: "Ingresa los minutos de colación." })
    .int()
    .min(0, "La colación no puede ser negativa.")
    .max(240, "La colación no puede superar 240 minutos."),
});

export const attendanceBatchSchema = z.object({
  fecha: z.iso.date("Selecciona una fecha válida."),
  records: z
    .array(
      z.object({
        trabajador_id: z.uuid(),
        turno_id: z.union([z.literal(""), z.uuid()]),
        hora_entrada: timeValue,
        hora_salida: timeValue,
        estado: z.enum(attendanceStatuses),
        observacion: z.string().trim().max(500, "La observación no puede superar 500 caracteres."),
        horas_extras: z
          .union([
            z.literal(""),
            z.coerce.number({ error: "Ingresa un número de horas extra válido." })
              .finite()
              .min(0, "Las horas extras no pueden ser negativas.")
              .max(24, "Las horas extras no pueden superar 24."),
          ])
          .transform((value) => (value === "" ? null : value)),
      }),
    )
    .min(1, "Selecciona al menos un trabajador para guardar."),
});

export type AttendanceBatchInput = z.input<typeof attendanceBatchSchema>;
