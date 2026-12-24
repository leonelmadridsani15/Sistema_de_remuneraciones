"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/permissions/auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  adminAccountSchema,
  type AdminAccountFormValues,
} from "@/lib/validations/admin-account";

export type AdminAccountActionResult =
  | { success: true }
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

export async function createAdminAccount(
  input: AdminAccountFormValues,
): Promise<AdminAccountActionResult> {
  await requireRole(["superadmin"]);

  const parsed = adminAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del formulario.",
      errors: getValidationErrors(parsed.error),
    };
  }

  const supabaseAdmin = createServiceRoleClient();
  if (!supabaseAdmin) {
    return {
      success: false,
      message: "Falta configurar SUPABASE_SERVICE_ROLE_KEY en el entorno del servidor.",
    };
  }

  const { data: company, error: companyError } = await supabaseAdmin
    .from("empresas")
    .select("id")
    .eq("id", parsed.data.empresa_id)
    .eq("activa", true)
    .maybeSingle();

  if (companyError) {
    console.error(`[administradores] Validación de empresa falló: ${companyError.code}`);
    return { success: false, message: "No se pudo validar la empresa seleccionada." };
  }
  if (!company) {
    return { success: false, message: "La empresa seleccionada no existe o está inactiva." };
  }

  const { data: authData, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { nombre_completo: parsed.data.nombre_completo },
    });

  if (authError) {
    const duplicateEmail = /already|registered|exists/i.test(authError.message);
    return {
      success: false,
      message: duplicateEmail
        ? "Ya existe una cuenta con ese correo electrónico."
        : "No se pudo crear la cuenta. Verifica los datos e inténtalo nuevamente.",
    };
  }

  const authUser = authData.user;
  if (!authUser) {
    console.error("[administradores] Supabase no devolvió el usuario creado.");
    return { success: false, message: "No se pudo completar la creación de la cuenta." };
  }

  const { error: profileError } = await supabaseAdmin.from("perfiles").insert({
    id: authUser.id,
    empresa_id: company.id,
    nombre_completo: parsed.data.nombre_completo,
    email: parsed.data.email,
    rol: "admin",
    activo: true,
  });

  if (profileError) {
    console.error(`[administradores] Creación de perfil falló: ${profileError.code}`);
    const { error: cleanupError } = await supabaseAdmin.auth.admin.deleteUser(authUser.id);
    if (cleanupError) {
      console.error(
        `[administradores] No se pudo revertir la cuenta Auth: ${cleanupError.message}`,
      );
      return {
        success: false,
        message:
          "La cuenta de acceso se creó, pero no se pudo completar su perfil ni revertirla. Contacta soporte.",
      };
    }
    return {
      success: false,
      message: "No se pudo crear el perfil de administrador. No se guardó la cuenta.",
    };
  }

  revalidatePath("/administradores");
  return { success: true };
}
