"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import {
  profileNameSchema,
  profilePasswordSchema,
} from "@/lib/validations/profile";

export type ProfileActionResult =
  | { success: true; message: string }
  | { success: false; message: string; errors?: Record<string, string> };

function getValidationErrors(error: {
  issues: Array<{ path: PropertyKey[]; message: string }>;
}) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export async function updateProfileName(input: unknown): Promise<ProfileActionResult> {
  const profile = await requireAuth();
  const parsed = profileNameSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa tu nombre.",
      errors: getValidationErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user || userData.user.id !== profile.id) {
    return { success: false, message: "No se pudo validar la sesión actual." };
  }

  const { data, error } = await supabase
    .from("perfiles")
    .update({ nombre_completo: parsed.data.nombre_completo })
    .eq("id", userData.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(`[perfil] No se pudo actualizar el nombre: ${error.code}`);
    return { success: false, message: "No se pudo guardar tu nombre. Inténtalo nuevamente." };
  }
  if (!data) {
    return {
      success: false,
      message: "No se encontró tu perfil autenticado para actualizarlo.",
    };
  }

  revalidatePath("/perfil");
  return { success: true, message: "Nombre actualizado correctamente." };
}

export async function updateProfilePassword(input: unknown): Promise<ProfileActionResult> {
  await requireAuth();
  const parsed = profilePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los campos de contraseña.",
      errors: getValidationErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.nueva_contrasena,
  });

  if (error) {
    console.error(`[perfil] No se pudo actualizar la contraseña: ${error.code ?? "auth_error"}`);
    return {
      success: false,
      message: "No se pudo cambiar la contraseña. Verifica los requisitos e inténtalo nuevamente.",
    };
  }

  return { success: true, message: "Contraseña actualizada correctamente." };
}
