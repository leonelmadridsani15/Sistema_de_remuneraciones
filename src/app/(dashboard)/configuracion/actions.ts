"use server";

import { revalidatePath } from "next/cache";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { requireRole } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { companySettingsSchema } from "@/lib/validations/company-settings";

export type CompanySettingsActionResult =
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

export async function updateCompanySettings(
  input: unknown,
): Promise<CompanySettingsActionResult> {
  const profile = await requireRole(["admin", "superadmin"]);
  const parsed = companySettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del formulario.",
      errors: getValidationErrors(parsed.error),
    };
  }

  const company = await getCurrentCompanyContext(profile);
  if (!company) {
    return {
      success: false,
      message: "No hay una empresa única asociada a tu perfil para guardar los cambios.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("empresas")
    .update(parsed.data)
    .eq("id", company.empresa_id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(`[configuracion] No se pudieron actualizar los datos de empresa: ${error.code}`);
    return {
      success: false,
      message: error.code === "23505"
        ? "Ya existe una empresa con ese RUT."
        : "No se pudieron guardar los cambios. Inténtalo nuevamente.",
    };
  }

  if (!data) {
    return {
      success: false,
      message: "No se actualizó la empresa asociada a tu perfil. Verifica tus permisos.",
    };
  }

  for (const path of [
    "/configuracion",
    "/dashboard/configuracion",
    "/dashboard",
    "/liquidaciones",
    "/dashboard/liquidaciones",
    "/finiquitos",
    "/dashboard/finiquitos",
    "/reportes",
    "/dashboard/reportes",
    "/contratos",
    "/dashboard/trabajadores",
  ]) {
    revalidatePath(path);
  }

  return { success: true, message: "Cambios guardados correctamente." };
}
