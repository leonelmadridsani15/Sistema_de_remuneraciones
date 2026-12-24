"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { shiftSchema } from "@/lib/validations/attendance";

export type ShiftActionResult =
  | { success: true }
  | { success: false; message: string; errors?: Record<string, string> };

function value(formData: FormData, key: string) {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

export async function saveShift(formData: FormData): Promise<ShiftActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = shiftSchema.safeParse({
    id: value(formData, "id"),
    nombre: value(formData, "nombre"),
    hora_entrada: value(formData, "hora_entrada"),
    hora_salida: value(formData, "hora_salida"),
    minutos_colacion: value(formData, "minutos_colacion"),
  });
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos del turno.",
      errors: fieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const payload = {
    nombre: parsed.data.nombre,
    hora_entrada: parsed.data.hora_entrada,
    hora_salida: parsed.data.hora_salida,
    minutos_colacion: parsed.data.minutos_colacion,
  };
  const result = parsed.data.id
    ? await supabase
        .from("turnos")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("empresa_id", company.empresa_id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("turnos")
        .insert({ ...payload, empresa_id: company.empresa_id, activo: true })
        .select("id")
        .maybeSingle();

  if (result.error) {
    console.error(`[turnos] Guardar falló: ${result.error.code}`);
    return {
      success: false,
      message:
        result.error.code === "23505"
          ? "Ya existe un turno con ese nombre."
          : "No se pudo guardar el turno.",
    };
  }
  if (!result.data) return { success: false, message: "No se encontró el turno." };

  revalidatePath("/turnos");
  revalidatePath("/asistencia");
  return { success: true };
}

export async function toggleShift(id: string, active: boolean): Promise<ShiftActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };
  if (!z.uuid().safeParse(id).success || typeof active !== "boolean") {
    return { success: false, message: "La solicitud no es válida." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("turnos")
    .update({ activo: active })
    .eq("id", id)
    .eq("empresa_id", company.empresa_id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error(`[turnos] Cambiar estado falló: ${error.code}`);
    return { success: false, message: "No se pudo actualizar el estado del turno." };
  }
  if (!data) return { success: false, message: "No se encontró el turno." };

  revalidatePath("/turnos");
  revalidatePath("/asistencia");
  return { success: true };
}
