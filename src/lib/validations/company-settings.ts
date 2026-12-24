import { z } from "zod";
import { formatRut, isValidRut } from "@/lib/utils/rut";

const optionalText = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres.`).transform((value) => value || null);

const optionalRut = z
  .string()
  .trim()
  .transform((value) => value || null)
  .refine((value) => value === null || isValidRut(value), "Ingresa un RUT válido.")
  .transform((value) => (value ? formatRut(value) : null));

export const companySettingsSchema = z
  .object({
    razon_social: z.string().trim().min(1, "Ingresa la razón social.").max(200, "Máximo 200 caracteres."),
    rut: z
      .string()
      .trim()
      .min(1, "Ingresa el RUT de la empresa.")
      .refine(isValidRut, "Ingresa un RUT válido.")
      .transform(formatRut),
    giro: optionalText(200),
    direccion: optionalText(200),
    comuna: optionalText(100),
    ciudad: optionalText(100),
    telefono: optionalText(40),
    email_rrhh: z
      .string()
      .trim()
      .pipe(z.union([z.literal(""), z.email("Ingresa un correo de RR. HH. válido.")]))
      .transform((value) => value || null),
    representante_legal_nombre: optionalText(150),
    representante_legal_rut: optionalRut,
    mutual_seguridad: z.enum(["ACHS", "Mutual de Seguridad", "IST", "ISL"], {
      error: "Selecciona una mutual válida.",
    }),
    jornada_semanal_hrs: z.coerce
      .number({ error: "Ingresa una jornada semanal válida." })
      .int("La jornada debe ser un número entero.")
      .min(1, "La jornada debe ser de al menos 1 hora.")
      .max(60, "La jornada no puede superar 60 horas."),
    dia_pago_habitual: z.coerce
      .number({ error: "Ingresa un día de pago válido." })
      .int("El día de pago debe ser un número entero.")
      .min(1, "El día de pago debe estar entre 1 y 31.")
      .max(31, "El día de pago debe estar entre 1 y 31."),
    mostrar_logo_documentos: z.boolean(),
  });

export type CompanySettingsFormInput = z.input<typeof companySettingsSchema>;
