import { z } from "zod";

export const adminAccountSchema = z
  .object({
    nombre_completo: z
      .string()
      .trim()
      .min(2, "Ingresa el nombre completo.")
      .max(120, "El nombre no puede superar 120 caracteres."),
    email: z
      .string()
      .trim()
      .email("Ingresa un correo electrónico válido.")
      .transform((value) => value.toLowerCase()),
    empresa_id: z.uuid("Selecciona una empresa válida."),
    password: z
      .string()
      .min(8, "La contraseña debe tener al menos 8 caracteres.")
      .max(72, "La contraseña no puede superar 72 caracteres."),
    confirmPassword: z.string().min(1, "Confirma la contraseña."),
  })
  .superRefine((data, context) => {
    if (data.password !== data.confirmPassword) {
      context.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Las contraseñas no coinciden.",
      });
    }
  });

export type AdminAccountFormValues = z.input<typeof adminAccountSchema>;
