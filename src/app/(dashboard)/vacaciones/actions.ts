"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { requireRole } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import {
  absenceRequestSchema,
  absenceResolutionSchema,
  cancelAbsenceSchema,
  type AbsenceTypeValue,
} from "@/lib/validations/absence";
import type { AttendanceStatus } from "@/types/database";

export type AbsenceActionResult = {
  success: boolean;
  message: string;
  errors?: Record<string, string>;
  warning?: string;
};

function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

function revalidateAbsencePaths(workerId?: string) {
  revalidatePath("/vacaciones");
  revalidatePath("/dashboard/ausencias");
  revalidatePath("/dashboard/vacaciones");
  revalidatePath("/asistencia");
  revalidatePath("/dashboard/asistencia");
  if (workerId) {
    revalidatePath(`/trabajadores/${workerId}`);
    revalidatePath(`/dashboard/trabajadores/${workerId}`);
  }
}

const attendanceStatusByType: Record<AbsenceTypeValue, AttendanceStatus> = {
  vacaciones: "vacaciones",
  licencia_medica: "licencia",
  permiso_con_goce: "permiso",
  permiso_sin_goce: "permiso",
  dia_administrativo: "permiso",
};

export async function createAbsenceRequest(input: unknown): Promise<AbsenceActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = absenceRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los datos de la solicitud.",
      errors: fieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: worker, error: workerError } = await supabase
    .from("trabajadores")
    .select("id")
    .eq("id", parsed.data.trabajador_id)
    .eq("empresa_id", company.empresa_id)
    .eq("activo", true)
    .maybeSingle();

  if (workerError) throw workerError;
  if (!worker) {
    return { success: false, message: "El trabajador no pertenece a esta empresa o está inactivo." };
  }

  const { error } = await supabase
    .from("solicitudes_ausencia")
    .insert({
      ...parsed.data,
      empresa_id: company.empresa_id,
      estado: "pendiente",
      motivo: parsed.data.motivo || null,
    });

  if (error) {
    console.error(`[ausencias] Crear solicitud falló: ${error.code}`);
    return { success: false, message: "No se pudo crear la solicitud de ausencia." };
  }

  revalidateAbsencePaths(parsed.data.trabajador_id);
  return { success: true, message: "La solicitud quedó registrada como pendiente." };
}

function weekdaysBetween(start: string, end: string) {
  const dates: string[] = [];
  const date = new Date(`${start}T00:00:00Z`);
  const lastDate = new Date(`${end}T00:00:00Z`);
  while (date <= lastDate) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) dates.push(date.toISOString().slice(0, 10));
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return dates;
}

async function syncMissingAttendance(
  companyId: string,
  request: {
    id: string;
    trabajador_id: string;
    tipo: AbsenceTypeValue;
    fecha_inicio: string;
    fecha_fin: string;
  },
) {
  const days = weekdaysBetween(request.fecha_inicio, request.fecha_fin);
  if (!days.length) return null;

  const supabase = await createClient();
  const { error } = await supabase.from("asistencias").upsert(
    days.map((fecha) => ({
      empresa_id: companyId,
      trabajador_id: request.trabajador_id,
      fecha,
      estado: attendanceStatusByType[request.tipo],
      observacion: `Solicitud de ausencia aprobada (${request.id}).`,
    })),
    {
      onConflict: "empresa_id,trabajador_id,fecha",
      ignoreDuplicates: true,
    },
  );
  return error;
}

export async function resolveAbsenceRequest(input: unknown): Promise<AbsenceActionResult> {
  const profile = await requireRole(["admin", "superadmin"]);
  const company = await getCurrentCompanyContext(profile);
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = absenceResolutionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa la resolución de la solicitud.",
      errors: fieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: request, error: updateError } = await supabase
    .from("solicitudes_ausencia")
    .update({
      estado: parsed.data.decision,
      observacion_admin: parsed.data.observacion_admin || null,
      resuelto_por: profile.id,
      resuelto_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id)
    .eq("empresa_id", company.empresa_id)
    .eq("estado", "pendiente")
    .select("id, trabajador_id, tipo, fecha_inicio, fecha_fin")
    .maybeSingle();

  if (updateError) {
    console.error(`[ausencias] Resolver solicitud falló: ${updateError.code}`);
    return { success: false, message: "No se pudo resolver la solicitud." };
  }
  if (!request) {
    return { success: false, message: "La solicitud no existe o ya fue resuelta." };
  }

  let warning: string | undefined;
  if (parsed.data.decision === "aprobada" && parsed.data.sincronizar_asistencia) {
    const syncError = await syncMissingAttendance(company.empresa_id, request);
    if (syncError) {
      console.error(`[ausencias] Sincronizar asistencia falló: ${syncError.code}`);
      warning = "La solicitud fue aprobada, pero no se pudieron crear los registros de asistencia.";
    }
  }

  revalidateAbsencePaths(request.trabajador_id);
  return {
    success: true,
    message: parsed.data.decision === "aprobada" ? "Solicitud aprobada." : "Solicitud rechazada.",
    warning,
  };
}

export async function cancelAbsenceRequest(input: unknown): Promise<AbsenceActionResult> {
  const profile = await requireRole(["admin", "superadmin"]);
  const company = await getCurrentCompanyContext(profile);
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = cancelAbsenceSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "La solicitud no es válida." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("solicitudes_ausencia")
    .update({
      estado: "cancelada",
      resuelto_por: profile.id,
      resuelto_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id)
    .eq("empresa_id", company.empresa_id)
    .eq("estado", "pendiente")
    .select("trabajador_id")
    .maybeSingle();

  if (error) {
    console.error(`[ausencias] Cancelar solicitud falló: ${error.code}`);
    return { success: false, message: "No se pudo cancelar la solicitud." };
  }
  if (!data) return { success: false, message: "La solicitud no existe o ya fue resuelta." };

  revalidateAbsencePaths(data.trabajador_id);
  return { success: true, message: "Solicitud cancelada." };
}
