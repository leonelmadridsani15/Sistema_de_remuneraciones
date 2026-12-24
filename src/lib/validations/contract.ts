import { z } from "zod";
import type { ContractType } from "@/types/database";

const CONTRACT_TYPES: ContractType[] = [
  "indefinido",
  "plazo_fijo",
  "obra_faena",
  "honorarios",
];
const CONTRACT_STATUSES = ["vigente", "finalizado", "anexo_pendiente"] as const;

export const contractSchema = z
  .object({
    id: z.union([z.literal(""), z.uuid()]),
    trabajador_id: z.uuid("Selecciona un trabajador."),
    cargo_id: z.union([z.literal(""), z.uuid()]),
    tipo_contrato: z.enum(CONTRACT_TYPES, {
      error: "Selecciona un tipo de contrato.",
    }),
    fecha_inicio: z.iso.date("Ingresa una fecha de inicio válida."),
    fecha_termino: z
      .union([z.literal(""), z.iso.date("Ingresa una fecha de término válida.")])
      .transform((value) => value || null),
    sueldo_base: z.coerce
      .number({ error: "Ingresa un sueldo base válido." })
      .finite()
      .min(0, "El sueldo base no puede ser negativo.")
      .max(9999999999.99, "El sueldo base supera el máximo permitido."),
    gratificacion_legal: z.boolean(),
    horas_semanales: z.coerce
      .number({ error: "Ingresa las horas semanales." })
      .int("Las horas deben ser un número entero.")
      .min(1, "Las horas semanales deben ser mayores a 0.")
      .max(60, "Las horas semanales no pueden superar 60."),
    estado: z.enum(CONTRACT_STATUSES, { error: "Selecciona el estado." }),
  })
  .superRefine((data, context) => {
    if (data.fecha_termino && data.fecha_termino < data.fecha_inicio) {
      context.addIssue({
        code: "custom",
        path: ["fecha_termino"],
        message: "La fecha de término debe ser igual o posterior al inicio.",
      });
    }
    if (data.tipo_contrato !== "indefinido" && !data.fecha_termino) {
      context.addIssue({
        code: "custom",
        path: ["fecha_termino"],
        message: "Indica la fecha de término para este tipo de contrato.",
      });
    }
    if (data.estado === "finalizado" && !data.fecha_termino) {
      context.addIssue({
        code: "custom",
        path: ["fecha_termino"],
        message: "Un contrato finalizado debe tener fecha de término.",
      });
    }
  });

export type ContractFormValues = z.input<typeof contractSchema>;
