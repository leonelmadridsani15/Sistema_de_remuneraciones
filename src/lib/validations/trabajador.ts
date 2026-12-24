import { z } from "zod";
import { formatRut, isValidRut } from "@/lib/utils/rut";

export const AFP_OPTIONS = [
  "Capital",
  "Cuprum",
  "Habitat",
  "Modelo",
  "PlanVital",
  "ProVida",
  "Uno",
] as const;

export const ACCOUNT_TYPE_OPTIONS = [
  "Cuenta corriente",
  "Cuenta vista / CuentaRUT",
  "Cuenta de ahorro",
] as const;

const optionalText = z.string().trim().transform((value) => value || null);
const optionalDate = z
  .union([z.literal(""), z.iso.date("Ingresa una fecha válida.")], {
    error: "Ingresa una fecha válida.",
  })
  .transform((value) => value || null);

export const trabajadorSchema = z
  .object({
    rut: z
      .string()
      .trim()
      .min(1, "Ingresa el RUT.")
      .refine(isValidRut, "Ingresa un RUT válido.")
      .transform(formatRut),
    nombres: z.string().trim().min(1, "Ingresa los nombres.").max(100, "Máximo 100 caracteres."),
    apellido_paterno: z
      .string()
      .trim()
      .min(1, "Ingresa el apellido paterno.")
      .max(100, "Máximo 100 caracteres."),
    apellido_materno: optionalText,
    fecha_nacimiento: optionalDate,
    email: z
      .union([z.literal(""), z.email("Ingresa un correo electrónico válido.")])
      .transform((value) => value || null),
    telefono: optionalText,
    direccion: optionalText,
    afp: z
      .union([z.literal(""), z.enum(AFP_OPTIONS)], {
        error: "Selecciona una AFP válida.",
      })
      .transform((value) => (value === "" ? null : value)),
    sistema_salud: z.enum(["Fonasa", "Isapre"], {
      error: "Selecciona Fonasa o Isapre.",
    }),
    isapre_nombre: optionalText,
    plan_isapre_uf: z
      .coerce.number({ error: "Ingresa un plan Isapre válido." })
      .finite("Ingresa un plan Isapre válido.")
      .min(0, "El plan Isapre no puede ser negativo.")
      .max(999.999, "El plan Isapre supera el máximo permitido.")
      .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-8, {
        message: "El plan Isapre admite hasta tres decimales.",
      }),
    cargas_familiares: z
      .coerce.number({ error: "Ingresa un número válido de cargas familiares." })
      .int("Las cargas familiares deben ser un número entero.")
      .min(0, "Las cargas familiares no pueden ser negativas.")
      .max(2_147_483_647, "El número de cargas familiares supera el máximo permitido."),
    banco: optionalText,
    tipo_cuenta: z
      .union([z.literal(""), z.enum(ACCOUNT_TYPE_OPTIONS)], {
        error: "Selecciona un tipo de cuenta válido.",
      })
      .transform((value) => (value === "" ? null : value)),
    numero_cuenta: optionalText,
    activo: z.boolean(),
  })
  .superRefine((data, context) => {
    if (data.sistema_salud === "Isapre" && !data.isapre_nombre) {
      context.addIssue({
        code: "custom",
        path: ["isapre_nombre"],
        message: "Indica el nombre de la Isapre.",
      });
    }
  })
  .transform((data) =>
    data.sistema_salud === "Fonasa"
      ? { ...data, isapre_nombre: null, plan_isapre_uf: 0 }
      : data,
  );

export type TrabajadorFormValues = z.input<typeof trabajadorSchema>;
