import { z } from "zod";
import type { TerminationCause } from "@/types/database";

export const terminationCauses: TerminationCause[] = [
  "renuncia_voluntaria_159_2",
  "mutuo_acuerdo_159_1",
  "vencimiento_plazo_159_4",
  "conclusion_obra_159_5",
  "necesidades_empresa_161_1",
  "despido_disciplinario_160",
];

export const finiquitoInputSchema = z.object({
  trabajador_id: z.uuid("Selecciona un trabajador."),
  contrato_id: z.uuid("Selecciona un contrato vigente."),
  fecha_termino: z.iso.date("Ingresa una fecha de término válida."),
  causal_termino: z.enum(terminationCauses, {
    error: "Selecciona una causal de término.",
  }),
  aviso_previo_dado: z.boolean(),
  base_calculo_mensual: z.coerce
    .number({ error: "Ingresa la última remuneración mensual." })
    .finite()
    .positive("La base de cálculo debe ser mayor que cero.")
    .max(999999999999.99, "La base de cálculo supera el máximo permitido."),
  dias_vacaciones_pendientes: z.number()
    .finite()
    .min(0, "Los días de vacaciones no pueden ser negativos.")
    .max(500, "Los días de vacaciones superan el máximo permitido.")
    .nullable(),
  otros_haberes: z.coerce
    .number()
    .finite()
    .min(0, "Otros haberes no pueden ser negativos.")
    .max(999999999999.99, "El monto supera el máximo permitido."),
  descuentos_afc_empleador: z.coerce
    .number()
    .finite()
    .min(0, "El descuento AFC no puede ser negativo.")
    .max(999999999999.99, "El monto supera el máximo permitido."),
  otros_descuentos: z.coerce
    .number()
    .finite()
    .min(0, "Otros descuentos no pueden ser negativos.")
    .max(999999999999.99, "El monto supera el máximo permitido."),
  observacion: z.string().trim().max(2000, "La observación no puede superar 2.000 caracteres."),
});

export const finiquitoStatusSchema = z.object({
  id: z.uuid("El finiquito no es válido."),
  accion: z.enum(["emitir", "pagar", "anular"]),
});

export type FiniquitoFormInput = z.input<typeof finiquitoInputSchema>;
export type ValidatedFiniquitoInput = z.output<typeof finiquitoInputSchema>;
