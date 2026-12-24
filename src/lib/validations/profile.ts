import { z } from "zod";

export const profileNameSchema = z.object({
  nombre_completo: z
    .string()
    .trim()
    .min(2, "Ingresa tu nombre completo.")
    .max(120, "El nombre no puede superar 120 caracteres."),
});

export const profilePasswordSchema = z
  .object({
    nueva_contrasena: z
      .string()
      .min(8, "La contraseña debe tener al menos 8 caracteres.")
      .max(72, "La contraseña no puede superar 72 caracteres."),
    confirmar_contrasena: z.string().min(1, "Confirma tu nueva contraseña."),
  })
  .superRefine((data, context) => {
    if (data.nueva_contrasena !== data.confirmar_contrasena) {
      context.addIssue({
        code: "custom",
        path: ["confirmar_contrasena"],
        message: "Las contraseñas no coinciden.",
      });
    }
  });
