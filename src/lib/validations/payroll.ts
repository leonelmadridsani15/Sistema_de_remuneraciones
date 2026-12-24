import { z } from "zod";
import type { RemunerationConceptType } from "@/types/database";

const conceptTypes: RemunerationConceptType[] = [
  "haber_imponible",
  "haber_no_imponible",
  "descuento_legal",
  "descuento_otro",
];

export const payrollPeriodSchema = z
  .string()
  .regex(/^(?:19|20|21)\d{2}-(0[1-9]|1[0-2])$/, "Selecciona un período válido.");

export const payrollParametersSchema = z.object({
  periodo: payrollPeriodSchema,
  sueldo_minimo: z.coerce.number().finite().positive("El sueldo mínimo debe ser mayor que cero."),
  valor_uf: z.coerce.number().finite().positive("El valor de la UF debe ser mayor que cero."),
  valor_utm: z.coerce.number().finite().positive("El valor de la UTM debe ser mayor que cero."),
  tope_imponible_afp_uf: z.coerce
    .number()
    .finite()
    .positive("El tope imponible AFP debe ser mayor que cero."),
  tope_imponible_afc_uf: z.coerce
    .number()
    .finite()
    .positive("El tope imponible AFC debe ser mayor que cero."),
  sis_porcentaje: z.coerce
    .number()
    .finite()
    .min(0, "El porcentaje SIS no puede ser negativo.")
    .max(100, "El porcentaje SIS no puede superar 100."),
});

export const remunerationConceptSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  codigo: z
    .string()
    .trim()
    .min(2, "Ingresa un código de al menos 2 caracteres.")
    .max(50, "El código no puede superar 50 caracteres.")
    .regex(/^[A-Za-z0-9_-]+$/, "Usa solo letras, números, guion o guion bajo."),
  nombre: z.string().trim().min(2, "Ingresa un nombre.").max(100),
  tipo: z.enum(conceptTypes, { error: "Selecciona un tipo de concepto." }),
  monto_default: z.coerce
    .number()
    .finite()
    .min(0, "El monto no puede ser negativo.")
    .max(9999999999.99, "El monto supera el máximo permitido."),
  es_fijo: z.boolean(),
  activo: z.boolean(),
});

export const setConceptActiveSchema = z.object({
  id: z.uuid(),
  activo: z.boolean(),
});

export const payrollGenerationSchema = z.object({
  periodo: payrollPeriodSchema,
});

export const payrollPeriodActionSchema = z.object({
  periodo: payrollPeriodSchema,
  accion: z.enum(["emitir", "pagar", "anular"]),
});

export const payrollStatusActionSchema = z.object({
  id: z.uuid(),
  accion: z.enum(["emitir", "pagar", "anular"]),
});

export const payrollAdjustmentSchema = z.object({
  id: z.uuid(),
  concepto_id: z.union([z.literal(""), z.uuid()]),
  descripcion: z.string().trim().min(2, "Ingresa una descripción.").max(120),
  tipo: z.enum(["haber_imponible", "haber_no_imponible", "descuento_legal", "descuento_otro"]),
  monto: z.coerce
    .number()
    .finite()
    .positive("El monto debe ser mayor que cero.")
    .max(9999999999.99, "El monto supera el máximo permitido."),
});
