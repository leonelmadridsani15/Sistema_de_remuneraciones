"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentCompanyContext } from "@/lib/permissions/company-context";
import { createClient } from "@/lib/supabase/server";
import { attendanceBatchSchema } from "@/lib/validations/attendance";

export type AttendanceActionResult = {
  success: boolean;
  message: string;
  errors?: Record<string, string>;
};

function durationMinutes(start: string, end: string) {
  const [startHour, startMinute] = start.split(":").map(Number);
  const [endHour, endMinute] = end.split(":").map(Number);
  const startTotal = startHour * 60 + startMinute;
  let endTotal = endHour * 60 + endMinute;
  if (endTotal < startTotal) endTotal += 24 * 60;
  return endTotal - startTotal;
}

function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

export async function saveAttendanceBatch(
  date: string,
  entries: unknown,
): Promise<AttendanceActionResult> {
  const company = await getCurrentCompanyContext();
  if (!company) return { success: false, message: "No hay una empresa activa asignada." };

  const parsed = attendanceBatchSchema.safeParse({ fecha: date, records: entries });
  if (!parsed.success) {
    return {
      success: false,
      message: "Revisa los registros de asistencia.",
      errors: fieldErrors(parsed.error),
    };
  }

  const uniqueWorkerIds = new Set(parsed.data.records.map((item) => item.trabajador_id));
  if (uniqueWorkerIds.size !== parsed.data.records.length) {
    return { success: false, message: "Hay trabajadores repetidos en el lote." };
  }

  const supabase = await createClient();
  const workerIds = [...uniqueWorkerIds];
  const shiftIds = [
    ...new Set(
      parsed.data.records
        .map((item) => item.turno_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [{ data: workers, error: workersError }, shiftsResult] = await Promise.all([
    supabase
      .from("trabajadores")
      .select("id")
      .eq("empresa_id", company.empresa_id)
      .in("id", workerIds),
    shiftIds.length
      ? supabase
          .from("turnos")
          .select("id, hora_entrada, hora_salida, minutos_colacion")
          .eq("empresa_id", company.empresa_id)
          .in("id", shiftIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (workersError) throw workersError;
  if (shiftsResult.error) throw shiftsResult.error;
  if ((workers ?? []).length !== workerIds.length) {
    return { success: false, message: "Uno o más trabajadores no pertenecen a esta empresa." };
  }

  const shifts = new Map((shiftsResult.data ?? []).map((shift) => [shift.id, shift]));
  if (shiftIds.some((id) => !shifts.has(id))) {
    return { success: false, message: "Uno o más turnos no pertenecen a esta empresa." };
  }

  const rows = parsed.data.records.map((record) => {
    const shift = record.turno_id ? shifts.get(record.turno_id) : undefined;
    let hoursWorked = 0;
    let calculatedOvertime = 0;
    const countsAsWorked = record.estado === "presente" || record.estado === "atraso";
    if (countsAsWorked && record.hora_entrada && record.hora_salida) {
      let workedMinutes = durationMinutes(record.hora_entrada, record.hora_salida);
      if (shift) workedMinutes = Math.max(0, workedMinutes - shift.minutos_colacion);
      hoursWorked = Math.round((workedMinutes / 60) * 100) / 100;

      if (shift) {
        const scheduledMinutes = Math.max(
          0,
          durationMinutes(shift.hora_entrada, shift.hora_salida) - shift.minutos_colacion,
        );
        calculatedOvertime =
          Math.round((Math.max(0, workedMinutes - scheduledMinutes) / 60) * 100) / 100;
      }
    }

    return {
      empresa_id: company.empresa_id,
      trabajador_id: record.trabajador_id,
      turno_id: record.turno_id || null,
      fecha: parsed.data.fecha,
      hora_entrada: countsAsWorked ? record.hora_entrada : null,
      hora_salida: countsAsWorked ? record.hora_salida : null,
      horas_trabajadas: hoursWorked,
      horas_extras: countsAsWorked
        ? record.horas_extras ?? calculatedOvertime
        : 0,
      minutos_atraso:
        record.estado === "atraso" &&
        shift &&
        record.hora_entrada &&
        record.hora_entrada > shift.hora_entrada
          ? durationMinutes(shift.hora_entrada, record.hora_entrada)
          : 0,
      estado: record.estado,
      observacion: record.observacion || null,
    };
  });

  const { error } = await supabase
    .from("asistencias")
    .upsert(rows, { onConflict: "empresa_id,trabajador_id,fecha" });
  if (error) {
    console.error(`[asistencia] Guardar lote falló: ${error.code}`);
    return { success: false, message: "No se pudieron guardar los registros de asistencia." };
  }

  revalidatePath("/asistencia");
  revalidatePath("/turnos");
  revalidatePath("/trabajadores");
  revalidatePath("/dashboard/trabajadores");
  for (const id of workerIds) {
    revalidatePath(`/trabajadores/${id}`);
    revalidatePath(`/dashboard/trabajadores/${id}`);
  }
  return { success: true, message: `Se guardaron ${rows.length} registros de asistencia.` };
}
