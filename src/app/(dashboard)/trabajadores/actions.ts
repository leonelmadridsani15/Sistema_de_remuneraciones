"use server";

import { revalidatePath } from "next/cache";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import {
  trabajadorSchema,
  type TrabajadorFormValues,
} from "@/lib/validations/trabajador";

export type TrabajadorActionResult =
  | { success: true; id: string }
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

function revalidateWorkerPaths(id?: string) {
  revalidatePath("/trabajadores");
  revalidatePath("/dashboard/trabajadores");
  if (id) {
    revalidatePath(`/trabajadores/${id}`);
    revalidatePath(`/trabajadores/${id}/editar`);
    revalidatePath(`/dashboard/trabajadores/${id}`);
    revalidatePath(`/dashboard/trabajadores/${id}/editar`);
  }
}

function databaseError(action: string, error: { code: string }) {
  console.error(`[trabajadores] ${action} falló. Código Supabase: ${error.code}`);
  return {
    success: false as const,
    message:
      error.code === "23505"
        ? "Ya existe un trabajador con ese RUT en la empresa."
        : "No se pudo guardar la información. Inténtalo nuevamente.",
  };
}

export async function createWorker(
  input: TrabajadorFormValues,
): Promise<TrabajadorActionResult> {
  const companyContext = await getCurrentCompanyContext();
  if (!companyContext) {
    return { success: false, message: "Selecciona una empresa antes de crear trabajadores." };
  }

  const parsed = trabajadorSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los campos indicados antes de guardar.",
      errors: getValidationErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trabajadores")
    .insert({ ...parsed.data, empresa_id: companyContext.empresa_id })
    .select("id")
    .single();

  if (error) return databaseError("crear", error);

  revalidateWorkerPaths(data.id);
  return { success: true, id: data.id };
}

export async function updateWorker(
  id: string,
  input: TrabajadorFormValues,
): Promise<TrabajadorActionResult> {
  const companyContext = await getCurrentCompanyContext();
  if (!companyContext) {
    return { success: false, message: "Selecciona una empresa antes de editar trabajadores." };
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return { success: false, message: "El identificador del trabajador no es válido." };
  }

  const parsed = trabajadorSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los campos indicados antes de guardar.",
      errors: getValidationErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trabajadores")
    .update(parsed.data)
    .eq("id", id)
    .eq("empresa_id", companyContext.empresa_id)
    .select("id")
    .maybeSingle();

  if (error) return databaseError("actualizar", error);
  if (!data) {
    return { success: false, message: "No se encontró el trabajador en tu empresa." };
  }

  revalidateWorkerPaths(id);
  return { success: true, id: data.id };
}

export async function setWorkerActive(
  id: string,
  active: boolean,
): Promise<TrabajadorActionResult> {
  const companyContext = await getCurrentCompanyContext();
  if (!companyContext) {
    return { success: false, message: "Selecciona una empresa antes de cambiar el estado." };
  }

  if (
    typeof active !== "boolean" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
  ) {
    return { success: false, message: "La solicitud no es válida." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trabajadores")
    .update({ activo: active })
    .eq("id", id)
    .eq("empresa_id", companyContext.empresa_id)
    .select("id")
    .maybeSingle();

  if (error) return databaseError(active ? "activar" : "desactivar", error);
  if (!data) {
    return { success: false, message: "No se encontró el trabajador en tu empresa." };
  }

  revalidateWorkerPaths(id);
  return { success: true, id: data.id };
}
