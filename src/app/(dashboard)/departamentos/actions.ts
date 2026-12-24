"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";

export type ManagementActionResult =
  | { success: true }
  | { success: false; message: string; fieldErrors?: Record<string, string> };

const departmentSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  nombre: z.string().trim().min(2, "Ingresa un nombre de al menos 2 caracteres.").max(100),
  descripcion: z.string().trim().max(500, "Máximo 500 caracteres."),
});

const jobSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  departamento_id: z.union([z.literal(""), z.uuid()]),
  nombre: z.string().trim().min(2, "Ingresa un nombre de al menos 2 caracteres.").max(100),
});

function getFieldErrors(error: z.ZodError) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  return fieldErrors;
}

function readFormText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function saveDepartment(
  formData: FormData,
): Promise<ManagementActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = departmentSchema.safeParse({
    id: readFormText(formData, "id"),
    nombre: readFormText(formData, "nombre"),
    descripcion: readFormText(formData, "descripcion"),
  });
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del departamento.",
      fieldErrors: getFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const payload = {
    nombre: parsed.data.nombre,
    descripcion: parsed.data.descripcion || null,
  };
  const result = parsed.data.id
    ? await supabase
        .from("departamentos")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("empresa_id", company.empresa_id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("departamentos")
        .insert({ ...payload, empresa_id: company.empresa_id })
        .select("id")
        .maybeSingle();

  if (result.error) {
    console.error(`[departamentos] Guardar falló: ${result.error.code}`);
    return {
      success: false,
      message:
        result.error.code === "23505"
          ? "Ya existe un departamento con ese nombre."
          : "No se pudo guardar el departamento.",
    };
  }
  if (!result.data) return { success: false, message: "No se encontró el departamento." };

  revalidatePath("/departamentos");
  revalidatePath("/cargos");
  return { success: true };
}

export async function deleteDepartment(id: string): Promise<ManagementActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  if (!z.uuid().safeParse(id).success) {
    return { success: false, message: "El departamento no es válido." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("departamentos")
    .delete()
    .eq("id", id)
    .eq("empresa_id", company.empresa_id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(`[departamentos] Eliminar falló: ${error.code}`);
    return {
      success: false,
      message:
        error.code === "23503"
          ? "No puedes eliminar un departamento que tenga cargos asignados."
          : "No se pudo eliminar el departamento.",
    };
  }
  if (!data) return { success: false, message: "No se encontró el departamento." };

  revalidatePath("/departamentos");
  revalidatePath("/cargos");
  return { success: true };
}

export async function saveJob(formData: FormData): Promise<ManagementActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = jobSchema.safeParse({
    id: readFormText(formData, "id"),
    departamento_id: readFormText(formData, "departamento_id"),
    nombre: readFormText(formData, "nombre"),
  });
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del cargo.",
      fieldErrors: getFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const departmentId = parsed.data.departamento_id || null;
  if (departmentId) {
    const { data: department, error: departmentError } = await supabase
      .from("departamentos")
      .select("id")
      .eq("id", departmentId)
      .eq("empresa_id", company.empresa_id)
      .maybeSingle();
    if (departmentError) throw departmentError;
    if (!department) {
      return { success: false, message: "El departamento no pertenece a esta empresa." };
    }
  }

  const payload = { nombre: parsed.data.nombre, departamento_id: departmentId };
  const result = parsed.data.id
    ? await supabase
        .from("cargos")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("empresa_id", company.empresa_id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("cargos")
        .insert({ ...payload, empresa_id: company.empresa_id })
        .select("id")
        .maybeSingle();

  if (result.error) {
    console.error(`[cargos] Guardar falló: ${result.error.code}`);
    return { success: false, message: "No se pudo guardar el cargo." };
  }
  if (!result.data) return { success: false, message: "No se encontró el cargo." };

  revalidatePath("/departamentos");
  revalidatePath("/cargos");
  revalidatePath("/contratos");
  return { success: true };
}

export async function deleteJob(id: string): Promise<ManagementActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  if (!z.uuid().safeParse(id).success) return { success: false, message: "El cargo no es válido." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cargos")
    .delete()
    .eq("id", id)
    .eq("empresa_id", company.empresa_id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(`[cargos] Eliminar falló: ${error.code}`);
    return {
      success: false,
      message:
        error.code === "23503"
          ? "No puedes eliminar un cargo utilizado por un contrato."
          : "No se pudo eliminar el cargo.",
    };
  }
  if (!data) return { success: false, message: "No se encontró el cargo." };

  revalidatePath("/departamentos");
  revalidatePath("/cargos");
  return { success: true };
}
